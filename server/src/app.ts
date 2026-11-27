import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { eq } from "drizzle-orm";
import { Discovery } from "./network/DeviceDiscoverer.js";
import { db, databasePath } from "./db/db.js";
import { usersTable, nodes } from "./db/sqema.js";

import {
  startWebSocketServer,
  onTextMessage,
  onConnection,
  activeDeviceSockets,
  onBinaryMessage,
} from "./network/NetworkManager.js";
import { handleTextPacket, handleBinaryPacket } from "./network/handlers.js";

import { appServer } from "./api/AppServer.js";
import { fileRoutes } from "./api/fileRoutes.js";
import { pluginRoutes } from "./api/pluginRoutes.js";
import { registerChatHandlers } from "./api/chatHandlers.js";
import { registerMessageHandlers } from "./api/messageHanglers.js";
import { registerDeviceHandlers } from "./api/deviceHandlers.js";
import { registerNotificationHandlers } from "./api/notificationHandlers.js";
import { notificationService } from "./services/NotificationService.js";

import { UserController } from "./controllers/UserController.js";
import { MessageController } from "./controllers/MessageController.js";
import { ChatController } from "./controllers/ChatController.js";
import { UserDbService } from "./repositories/DeviceDiscoverer.js";
import { MessageDbService } from "./repositories/MessageRepository.js";

export async function startApp() {
  const identityPath = path.join(path.dirname(databasePath), "device-id");
  try {
    fs.writeFileSync(identityPath, randomUUID(), { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  const myDeviceId = fs.readFileSync(identityPath, "utf8").trim();
  const accountId = myDeviceId;
  await db.insert(usersTable).values({ name: hostname(), accountId }).onConflictDoNothing();
  const [profile] = await db.select().from(usersTable).where(eq(usersTable.accountId, accountId));
  let userName = profile?.name ?? hostname();

  // Общий чат доступен при первом запуске и имеет одинаковый ID на устройствах.
  await db.insert(nodes).values({ id: "hello", type: "chat", name: "Общий чат" }).onConflictDoNothing();

  // Контроллеры
  const userController = new UserController(new UserDbService(), accountId);
  const messageController = new MessageController(
    myDeviceId,
    userController,
    new MessageDbService(),
  );
  const chatController = new ChatController(myDeviceId, userController);

  const peerIds = new WeakMap<object, string>();
  onConnection(ws => ws.send(JSON.stringify({ type: "AUTH", deviceId: myDeviceId, name: hostname() })));
  onTextMessage(async (ws, msg, address) => {
    try {
      if (msg.type === "AUTH") {
        if (peerIds.has(ws) || typeof msg.deviceId !== "string" ||
            !/^[0-9a-f-]{36}$/i.test(msg.deviceId) || msg.deviceId === myDeviceId) return;
        const peerId = msg.deviceId;
        peerIds.set(ws, peerId);
        const name = typeof msg.name === "string" ? msg.name.trim().slice(0, 120) : peerId;
        await db.insert(usersTable).values({ name: name || peerId, accountId: peerId }).onConflictDoNothing();
        await userController.handleDiscoveredDevice(peerId, peerId, address);
        if (ws.readyState === ws.OPEN) activeDeviceSockets.set(peerId, ws);
        return;
      }
      const peerId = peerIds.get(ws);
      if (!peerId || activeDeviceSockets.get(peerId) !== ws || !(await userController.isDeviceTrusted(peerId))) return;
      handleTextPacket(ws, { ...msg, senderDeviceId: peerId }, messageController, chatController);
    } catch (error) {
      console.warn("[P2P] Не удалось обработать пакет:", error);
    }
  });
  onBinaryMessage(async (ws, buf) => {
    const peerId = peerIds.get(ws);
    if (peerId && activeDeviceSockets.get(peerId) === ws && await userController.isDeviceTrusted(peerId)) {
      await handleBinaryPacket(ws, buf).catch(error => console.warn('[P2P]', error));
    }
  });
  const peerServer = startWebSocketServer(0);
  peerServer?.once("listening", () => {
    const address = peerServer.address();
    if (address && typeof address === "object") {
      const stopDiscovery = Discovery(myDeviceId, address.port);
      peerServer.once("close", stopDiscovery);
    }
  });

  // Регистрация хендлеров для UI
  registerChatHandlers(chatController);
  registerMessageHandlers(messageController);
  registerDeviceHandlers(userController);
  registerNotificationHandlers();

  // Отправка системного уведомления о запуске программы (один раз)
  notificationService.sendStartupNotification().catch(() => {});

  // Регистрация действия app:me для фронтенда
  appServer.register("app:me", async (data?: { name?: string }) => {
    const name = typeof data?.name === "string" ? data.name.trim().slice(0, 120) : "";
    if (name && name !== userName) {
      await db.update(usersTable).set({ name }).where(eq(usersTable.accountId, accountId));
      userName = name;
    }
    return {
      deviceId: myDeviceId,
      accountId: accountId,
      name: userName,
    };
  });

  // Действия для проверки и управления активным портом
  appServer.register("app:port:get", async () => {
    return {
      port: appServer.getActivePort(),
      wsUrl: `ws://127.0.0.1:${appServer.getActivePort()}`,
      httpUrl: `http://127.0.0.1:${appServer.getActivePort()}`,
    };
  });

  appServer.addRoute(fileRoutes);
  appServer.addRoute(pluginRoutes);

  // Выбираем порт: из env SNAPI_PORT, аргумента --port или сохраненного port.json (по умолч. 3000)
  let preferredPort = 3000;
  try {
    const appData = process.env.APPDATA || (process.env.USERPROFILE ? path.join(process.env.USERPROFILE, "AppData", "Roaming") : "");
    if (appData) {
      const cfgPath = path.join(appData, "Snapi", "port.json");
      if (fs.existsSync(cfgPath)) {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
        if (parsed.preferredPort || parsed.port) {
          preferredPort = Number(parsed.preferredPort || parsed.port);
        }
      }
    }
  } catch {}

  const cliPortArg = process.argv.find((a) => a.startsWith("--port="));
  if (process.env.SNAPI_PORT) {
    preferredPort = parseInt(process.env.SNAPI_PORT, 10);
  } else if (cliPortArg) {
    preferredPort = parseInt(cliPortArg.split("=")[1], 10);
  }

  await appServer.start(preferredPort, {
    allowedOrigins: [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:1420",
      "http://127.0.0.1:1420",
      "tauri://localhost",
      "http://tauri.localhost",
      "https://tauri.localhost",
    ],
    autoPort: true,
  });

  console.log(`[App] Все модули успешно запущены на порту ${appServer.getActivePort()}!`);
}
