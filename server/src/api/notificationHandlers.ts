import { appServer } from "./AppServer.js";
import { notificationService, type NotificationSettings } from "../services/NotificationService.js";

export function registerNotificationHandlers() {
  appServer.register("notification:subscribe-window", async (_data, socket) => {
    notificationService.subscribeWindow(socket);
    return { success: true };
  });
  // Отправка уведомления от фронтенда или модулей
  appServer.register("notification:send", async (data) => {
    if (typeof data?.title !== "string" || typeof data?.body !== "string") {
      throw new Error("Уведомлению нужны заголовок и текст.");
    }
    const success = await notificationService.send({
      title: data.title.slice(0, 100),
      body: data.body.slice(0, 300),
      type: typeof data.type === "string" ? data.type : "system",
      ...(["info", "success", "warning", "error"].includes(data.variant) ? { variant: data.variant } : {}),
      sound: data.sound,
    });
    return { success };
  });

  // Тестовое уведомление из окна настроек
  appServer.register("notification:test", async () => {
    const success = await notificationService.send({
      title: "Snapi Messenger",
      body: "Тестовое уведомление: системные оповещения и звук работают отлично!",
      type: "system",
      sound: true,
    });
    return { success };
  });

  // Получить текущие настройки уведомлений
  appServer.register("settings:notifications:get", async () => {
    await notificationService.init();
    return notificationService.getSettings();
  });

  // Сохранить настройки уведомлений
  appServer.register("settings:notifications:update", async (data) => {
    const patch: Partial<NotificationSettings> = {};
    for (const key of ["enabled", "sound", "startup", "messages", "devices", "files"] as const) {
      if (typeof data?.[key] === "boolean") patch[key] = data[key];
    }
    if (data?.plugins && typeof data.plugins === "object" && !Array.isArray(data.plugins)) {
      patch.plugins = Object.fromEntries(Object.entries(data.plugins).filter(
        ([key, value]) => /^plugin:[a-z][a-z0-9.-]{1,63}\/[a-z][a-z0-9_-]{0,31}$/.test(key) && typeof value === "boolean",
      )) as Record<string, boolean>;
    }
    await notificationService.updateSettings(patch);
    return { success: true };
  });
}
