import { FileManager } from "./FileManager.js";
import { MessageController } from "../controllers/MessageController.js";

export function handleTextPacket(
  ws: any,
  message: any,
  messageController: MessageController,
) {
  if (!message.type) return;

  // ПЕРЕХВАТЫВАЕМ ПОДГОТОВКУ К ФАЙЛУ
  if (message.type === "FILE_INCOMING") {
    FileManager.expectFile(ws, message.meta);
    return;
  }

  // Остальные текстовые пакеты (включая сообщения с массивами блоков)
  if (message.type === "MESSAGE_SYNC") {
    messageController.handleIncomingPacket(message);
  }
}

export async function handleBinaryPacket(ws: any, buffer: Buffer) {
  // ПРИНИМАЕМ БИНАРНИК И СОХРАНЯЕМ НА ДИСК
  const savedMeta = FileManager.receiveBinary(ws, buffer);
  const sender = ws.deviceId || "unknown-device";

  // Запись в БД полностью удалена. Ждем, когда фронтенд пришлет MESSAGE_SYNC
  // с единым JSON-объектом, ссылающимся на этот сохраненный файл.
  if (savedMeta) {
    console.log(
      `[Network] Файл ${savedMeta.fileName} от ${sender} успешно загружен в кэш.`,
    );
  }
}
