import { db } from "./db/db.js";
import { usersTable, nodes } from "./db/sqema.js";
import { generateIdUser } from "./utils/accountId.js";

import {
  startWebSocketServer,
  onTextMessage,
  onBinaryMessage,
} from "./network/NetworkManager.js";
import { handleTextPacket, handleBinaryPacket } from "./network/handlers.js";

import { appServer } from "./api/AppServer.js";
import { fileRoutes } from "./api/fileRoutes.js";
import { registerChatHandlers } from "./api/chatHandlers.js";
import { registerMessageHandlers } from "./api/messageHanglers.js";
import { registerDeviceHandlers } from "./api/deviceHandlers.js";

import { UserController } from "./controllers/UserController.js";
import { MessageController } from "./controllers/MessageController.js";
import { ChatController } from "./controllers/ChatController.js";
import { UserDbService } from "./repositories/DeviceDiscoverer.js";
import { MessageDbService } from "./repositories/MessageRepository.js";

export async function startApp() {
  const userName = "Артем";
  const accountId = generateIdUser(userName);
  const myDeviceId = `device-${accountId}-01`;

  // Инициализация БД
  try {
    await db.insert(usersTable).values({ name: userName, accountId });
  } catch (e) {}

  try {
    await db
      .insert(nodes)
      .values({ id: "test-chat-1", type: "chat", name: "Тестовая комната" });
  } catch (e) {}

  try {
    await db
      .insert(nodes)
      .values({ id: "hello", type: "chat", name: "Общий чат" });
  } catch (e) {}

  // Контроллеры
  const userController = new UserController(new UserDbService(), accountId);
  const messageController = new MessageController(
    myDeviceId,
    userController,
    new MessageDbService(),
  );
  const chatController = new ChatController(myDeviceId, userController);

  // Авторизуем тестовый браузер заранее
  await userController.handleDiscoveredDevice(
    "test-pc-01",
    accountId,
    "127.0.0.1",
    "pc",
  );

  // Сеть между устройствами (P2P, порт 8080)
  startWebSocketServer(8080);
  onTextMessage((ws, msg) =>
    handleTextPacket(ws, msg, messageController, chatController),
  );
  onBinaryMessage((ws, buf) => handleBinaryPacket(ws, buf));

  // Регистрация хендлеров для UI
  registerChatHandlers(chatController);
  registerMessageHandlers(messageController);
  registerDeviceHandlers(userController);

  // Регистрация действия app:me для фронтенда
  appServer.register("app:me", async () => {
    return {
      deviceId: myDeviceId,
      accountId: accountId,
      name: userName,
    };
  });

  appServer.addRoute(fileRoutes);
  appServer.start(3000, {
    allowedOrigins: ["http://localhost:5173", "http://127.0.0.1:5173"],
  });

  console.log(`[App] Все модули успешно запущены!`);
}
