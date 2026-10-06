import { appServer } from "./AppServer.js";
import { MessageController } from "../controllers/MessageController.js";

export function registerMessageHandlers(messageController: MessageController) {
  // Отправка собранного JSON-сообщения (текст + файлы)
  appServer.register("message:send", async (data) => {
    const { chatId, content } = data;
    return await messageController.sendMessage(chatId, content);
  });

  // Отправка бинарного файла по сети (вызывается фронтендом до message:send)
  appServer.register("file:broadcast", async (data) => {
    const { filePath, fileName } = data;
    return await messageController.broadcastFileToPeers(filePath, fileName);
  });
  appServer.register("message:edit", async (data) => {
    const { messageId, newContent } = data;
    return await messageController.editMessage(messageId, newContent);
  });
  appServer.register("message:delete", async (data) => {
    const { messageId, chatId } = data; // Достаем и chatId тоже
    return await messageController.deleteMessage(messageId, chatId);
  });
  appServer.register("file:download", async (data) => {
    const { filePath } = data;
    return await messageController.getFileForDownload(filePath);
  });
}
