// handlers.ts
import { FileManager } from "./FileManager.js";
import { MessageController } from "../controllers/MessageController.js";
import { ChatController } from "../controllers/ChatController.js";
import { getDeviceTransferConfig } from "../api/deviceHandlers.js";

function isChatAllowedForSync(chatId?: string): boolean {
  const cfg = getDeviceTransferConfig();
  if (cfg.syncAllMessages) return true;
  if (!chatId) return false;
  return cfg.syncChatIds.includes(chatId);
}

export function handleTextPacket(
  ws: any,
  message: any,
  messageController: MessageController,
  chatController: ChatController,
) {
  if (!message?.type) return;

  if (message.type === "FILE_INCOMING") {
    const accepted = FileManager.expectFile(ws, message.meta || {});
    if (!accepted) {
      ws.send(
        JSON.stringify({
          type: "FILE_REJECTED",
          reason: "FILE_SIZE_LIMIT_EXCEEDED",
          fileName: message.meta?.fileName,
        }),
      );
    }
    return;
  }

  if (message.type === "MESSAGE_SYNC") {
    const chatId = message.chatId ?? message.payload?.chatId ?? message.nodeId;
    if (!isChatAllowedForSync(chatId)) {
      console.log(
        `[Sync] Сообщение для чата ${chatId} пропущено по настройкам синхронизации`,
      );
      return;
    }
    messageController.handleIncomingPacket(message);
    return;
  }

  if (message.type === "NODE_SYNC") {
    chatController.handleIncomingPacket(message);
  }
}

export async function handleBinaryPacket(ws: any, buffer: Buffer) {
  const savedMeta = FileManager.receiveBinary(ws, buffer);
  const sender = ws.deviceId || "unknown-device";

  if (savedMeta) {
    console.log(
      `[Network] Файл ${savedMeta.fileName} от ${sender} успешно загружен в кэш.`,
    );
  }
}
