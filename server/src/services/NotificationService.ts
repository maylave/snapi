import { WebSocket } from "ws";
import { queueAndroidNotification } from "../api/androidNotificationRoute.js";
import { logDiagnostic } from "./diagnostics.js";
import cp from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { db } from "../db/db.js";
import { SettingsChatTable } from "../db/sqema.js";
import { eq } from "drizzle-orm";
import { appServer } from "../api/AppServer.js";

export interface NotificationSettings {
  enabled: boolean;
  sound: boolean;
  startup: boolean;
  messages: boolean;
  devices: boolean;
  files: boolean;
  plugins: Record<string, boolean>;
}

export const defaultNotificationSettings: NotificationSettings = {
  enabled: true,
  sound: true,
  startup: true,
  messages: true,
  devices: true,
  files: true,
  plugins: {},
};

export interface NotificationPayload {
  title: string;
  body: string;
  type?: string;
  id?: string;
  state?: "receiving" | "completed" | "error";
  variant?: "info" | "success" | "warning" | "error";
  sound?: boolean;
}

class NotificationService {
  private settings: NotificationSettings = { ...defaultNotificationSettings };
  private initialization?: Promise<void>;
  private startupNotificationSent = false;
  private settingsWrite = Promise.resolve();

  init() {
    return this.initialization ??= this.loadSettings();
  }

  private async loadSettings() {

    try {
      const rows = await db
        .select()
        .from(SettingsChatTable)
        .where(eq(SettingsChatTable.id, "app_notifications_settings"));
      const storedSettings = rows[0]?.settings;
      if (storedSettings) {
        const stored = typeof storedSettings === "string"
          ? JSON.parse(storedSettings)
          : storedSettings;
        this.settings = {
          ...defaultNotificationSettings,
          ...stored,
        };
      }
    } catch (e) {
      console.warn("[NotificationService] Ошибка чтения настроек из БД:", e);
    }

  }

  getSettings(): NotificationSettings {
    return { ...this.settings };
  }

  updateSettings(updates: Partial<NotificationSettings>) {
    const pending = this.settingsWrite.then(() => this.saveSettings(updates));
    this.settingsWrite = pending.catch(() => {});
    return pending;
  }

  private async saveSettings(updates: Partial<NotificationSettings>) {
    await this.init();
    const next = {
      ...this.settings,
      ...updates,
      plugins: { ...this.settings.plugins, ...updates.plugins },
    };
    try {
      await db
        .insert(SettingsChatTable)
        .values({
          id: "app_notifications_settings",
          name: "Настройки уведомлений",
          settings: next,
        })
        .onConflictDoUpdate({
          target: SettingsChatTable.id,
          set: {
            settings: next,
          },
        });
      this.settings = next;
      appServer.notify("settings:notifications:changed", this.getSettings());
    } catch (e) {
      throw new Error("Не удалось сохранить настройки уведомлений.", { cause: e });
    }
  }

  private findTauriAppBinary(): string | null {
    const candidates = [
      // 1. Рядом с текущим процессом (когда запускается в собранном приложении)
      path.join(path.dirname(process.execPath), "Snapi.exe"),
      path.join(path.dirname(process.execPath), "snapi-app.exe"),
      path.join(process.cwd(), "Snapi.exe"),
      path.join(process.cwd(), "snapi-app.exe"),
      // 2. Сборка из текущего проекта (target/release или target/debug)
      "C:\\Users\\Mi\\snapi-app\\src-tauri\\target\\release\\snapi-app.exe",
      path.resolve(process.cwd(), "src-tauri/target/release/snapi-app.exe"),
      path.resolve(process.cwd(), "../src-tauri/target/release/snapi-app.exe"),
      "C:\\Users\\Mi\\snapi-app\\src-tauri\\target\\debug\\snapi-app.exe",
      path.resolve(process.cwd(), "src-tauri/target/debug/snapi-app.exe"),
      path.resolve(process.cwd(), "../src-tauri/target/debug/snapi-app.exe"),
      // 3. Стандартные установленные папки
      "C:\\Program Files\\Snapi\\Snapi.exe",
      "C:\\Program Files\\Snapi\\snapi-app.exe",
      path.join(process.env.LOCALAPPDATA || "", "Programs\\Snapi\\Snapi.exe"),
      path.join(process.env.LOCALAPPDATA || "", "Programs\\Snapi\\snapi-app.exe"),
    ];

    for (const c of candidates) {
      if (fs.existsSync(c)) {
        return c;
      }
    }
    return null;
  }

  private playNotificationSound() {
    if (process.platform !== "win32") return;
    try {
      const proc = cp.spawn("powershell.exe", [
        "-NoProfile",
        "-Command",
        "[System.Media.SystemSounds]::Asterisk.Play()"
      ], {
        windowsHide: true,
        stdio: "ignore",
        detached: true,
      });
      proc.unref();
    } catch {}
  }

  private notificationWindows = new Set<WebSocket>();

  subscribeWindow(socket: WebSocket) {
    if (this.notificationWindows.has(socket)) return;
    this.notificationWindows.add(socket);
    socket.once("close", () => {
      this.notificationWindows.delete(socket);
    });
  }

  async send(payload: NotificationPayload): Promise<boolean> {
    await this.init();

    // 1. Проверяем глобальный переключатель уведомлений
    if (!this.settings.enabled) {
      console.log(`[NotificationService] Уведомления отключены пользователем, пропуск: ${payload.title}`);
      return false;
    }

    // 2. Проверяем переключатель по конкретному типу
    if (payload.type === "startup" && !this.settings.startup) {
      console.log("[NotificationService] Уведомления о запуске отключены");
      return false;
    }
    if (payload.type === "message" && !this.settings.messages) {
      console.log("[NotificationService] Уведомления о сообщениях отключены");
      return false;
    }
    if (payload.type === "device" && !this.settings.devices) {
      console.log("[NotificationService] Уведомления об устройствах отключены");
      return false;
    }

    if (payload.type === "file" && !this.settings.files) return false;
    if (payload.type?.startsWith("plugin:") && this.settings.plugins?.[payload.type] === false) return false;

    if (process.env.SNAPI_ANDROID_NOTIFICATION_TOKEN) {
      if (payload.state === "receiving") return false;
      queueAndroidNotification(payload.title, payload.body ?? "");
      return true;
    }

    const playSound = this.settings.sound && payload.sound !== false && payload.state !== "receiving";
    if (playSound) {
      this.playNotificationSound();
    }

    // 3. Проверяем: запущен ли клиент WebSocket (Tauri окно / браузер)
    const clientCount = appServer.getClientCount();

    if (process.platform === "win32") {
      const window = [...this.notificationWindows].find(socket => socket.readyState === WebSocket.OPEN);
      if (window) {
        window.send(JSON.stringify({
          event: "notification:custom",
          data: { ...payload, type: payload.type || "system" },
        }), error => {
          if (error && payload.state !== "receiving") this.sendNativeWindowsToast(payload.title, payload.body, false);
        });
        logDiagnostic("notification.window.sent");
      } else {
        if (payload.state !== "receiving") this.sendNativeWindowsToast(payload.title, payload.body, false);
      }
    } else if (clientCount > 0) {
      // Фронтенд или окно уведомления уже открыто — отправляем событие напрямую в Vue окно
      console.log(`[NotificationService] Отправка уведомления через открытый WebSocket (${clientCount} клиентов)`);
      appServer.notify("notification:custom", {
        ...payload,
        type: payload.type || "system",
      });
    } else {
      // Tauri НЕ был запущен — вызываем кастомное окно через бинарник Tauri в режиме --notification
      const tauriBin = this.findTauriAppBinary();
      if (tauriBin) {
        console.log(`[NotificationService] Tauri не открыт, запускаем кастомное окно уведомления: ${tauriBin}`);
        try {
          const child = cp.spawn(
            tauriBin,
            [
              "--notification",
              `--title=${payload.title}`,
              `--body=${payload.body}`,
              `--type=${payload.type || "system"}`,
            ],
            {
              detached: true,
              stdio: "ignore",
              windowsHide: true,
            }
          );
          child.unref();
        } catch (err) {
          console.error("[NotificationService] Не удалось запустить окно Tauri:", err);
          if (payload.state !== "receiving") this.sendNativeWindowsToast(payload.title, payload.body, false);
        }
      } else {
        // Резервный вариант: если бинарник приложения еще ни разу не скомпилирован
        console.warn("[NotificationService] Бинарник Tauri не найден, отправляем нативный тост");
        if (payload.state !== "receiving") this.sendNativeWindowsToast(payload.title, payload.body, false);
      }
    }

    // Оповещаем подписчиков общего канала
    appServer.notify("app:success", {
      action: "notification",
      message: `${payload.title}: ${payload.body}`,
    });

    return true;
  }

  async sendStartupNotification() {
    if (this.startupNotificationSent) return;
    this.startupNotificationSent = true;
    await this.init();

    if (!this.settings.enabled || !this.settings.startup) {
      return;
    }

    setTimeout(() => {
      this.send({
        title: "Snapi Messenger",
        body: "Сервис запущен и готов к работе в фоновом режиме!",
        type: "startup",
      });
    }, 1200);
  }

  private sendNativeWindowsToast(title: string, body: string, sound: boolean) {
    if (process.platform !== "win32") {
      console.log(`[Notification] ${title}: ${body}`);
      return;
    }

    const safeTitle = Buffer.from(title || "Snapi", "utf8").toString("base64");
    const safeBody = Buffer.from(body || "", "utf8").toString("base64");

    const psScript = `
try {
  $ErrorActionPreference = 'Stop'
  [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
  $template = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
  $textNodes = $template.GetElementsByTagName('text')
  $textNodes.Item(0).InnerText = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${safeTitle}'))
  $textNodes.Item(1).InnerText = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${safeBody}'))

  $audio = $template.CreateElement('audio')
  ${sound 
    ? `$audio.SetAttribute('src', 'ms-winsoundevent:Notification.Default')` 
    : `$audio.SetAttribute('silent', 'true')`}
  $template.DocumentElement.AppendChild($audio) | Out-Null

  $toast = [Windows.UI.Notifications.ToastNotification]::new($template)
  $appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
  [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show($toast)
} catch { exit 1 }
`;

    try {
      const base64 = Buffer.from(psScript, "utf16le").toString("base64");
      const proc = cp.spawn("powershell.exe", ["-NoProfile", "-EncodedCommand", base64], {
        windowsHide: true,
        stdio: "ignore",
        detached: true,
      });
      proc.once("error", () => logDiagnostic("notification.windows.failed", "PowerShell launch"));
      proc.once("exit", code => logDiagnostic(code === 0 ? "notification.windows.submitted" : "notification.windows.failed", String(code)));
      proc.unref();
    } catch (e) {
      console.warn("[NotificationService] Не удалось вызвать powershell toast:", e);
    }
  }
}

export const notificationService = new NotificationService();
