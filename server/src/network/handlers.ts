// handlers.ts
import { logDiagnostic } from "../services/diagnostics.js";
import { recordPeerTraffic } from "./NetworkManager.js";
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

export async function handleTextPacket(
  ws: any,
  message: any,
  messageController: MessageController,
  chatController: ChatController,
) {
  if (!message?.type) return;

  if (message.type === "SYNC_REQUEST") {
    const requested = message.syncAllMessages === true ? null :
      new Set(Array.isArray(message.chatIds) ? message.chatIds : []);
    const nodes = await chatController.loadInitialData();
    const byId = new Map(nodes.map(node => [node.id, node]));
    for (const chat of nodes) {
      if (ws.readyState !== 1) return;
      if (chat.type !== "chat" || !isChatAllowedForSync(chat.id) || (requested && !requested.has(chat.id))) continue;
      const ancestry = [chat];
      const visited = new Set([chat.id]);
      for (let parent = chat.parentId; parent && !visited.has(parent);) {
        const node = byId.get(parent);
        if (!node) break;
        visited.add(parent);
        ancestry.unshift(node);
        parent = node.parentId;
      }
      for (let offset = 0; ; offset += 50) {
        const messages = await messageController.loadMessagesChunk(chat.id, 50, offset);
        if (ws.readyState !== 1) return;
        for (const item of messages) FileManager.sendMessageFiles(ws, item.content);
        recordPeerTraffic(ws);
        await new Promise<void>((resolve, reject) => {
          ws.send(JSON.stringify({type:"SYNC_HISTORY",chatId:chat.id,nodes:offset === 0 ? ancestry : [],messages}),
            (error?: Error) => error ? reject(error) : resolve());
        });
        if (messages.length < 50) break;
      }
    }
    return;
  }

  if (message.type === "SYNC_HISTORY") {
    const {chatId, nodes, messages, senderDeviceId} = message;
    if (typeof chatId !== "string" || !isChatAllowedForSync(chatId) ||
      !Array.isArray(nodes) || !Array.isArray(messages) || messages.length > 50) return;
    logDiagnostic("history.batch", messages.length + " messages");
    for (const node of nodes) {
      if (node?.id && (node.id === chatId || node.type === "folder")) {
        await chatController.handleIncomingPacket({type:"NODE_SYNC", senderDeviceId, payload:{action:"CREATE",data:{node}}});
      }
    }
    for (const item of messages) {
      if (item?.chatId !== chatId) continue;
      await messageController.handleIncomingPacket({
        type:"MESSAGE_SYNC", senderDeviceId,
        payload:{action:"NEW_MESSAGE",data:{message:item,history:true},timestamp:Date.now()},
      });
    }
    return;
  }

  if (message.type === "FILE_REQUEST") {
    if (typeof message.fileId === "string") FileManager.sendMessageFiles(ws,{blocks:[{fileId:message.fileId}]});
    return;
  }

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
    const chatId = message.chatId ?? message.payload?.chatId ?? message.payload?.data?.message?.chatId ?? message.payload?.data?.chatId ?? message.nodeId;
    if (!isChatAllowedForSync(chatId)) {
      console.log(
        `[Sync] Сообщение для чата ${chatId} пропущено по настройкам синхронизации`,
      );
      return;
    }
    await messageController.handleIncomingPacket(message);
    return;
  }

  if (message.type === "NODE_SYNC") {
    await chatController.handleIncomingPacket(message);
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
