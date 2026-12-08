import { peerAccess, peerCanAccessChat } from "./peerAccess.js";
// handlers.ts
import { logDiagnostic } from "../services/diagnostics.js";
import { recordPeerTraffic } from "./NetworkManager.js";
import { FileManager } from "./FileManager.js";
import { MessageController } from "../controllers/MessageController.js";
import { ChatController } from "../controllers/ChatController.js";
import { isChatAllowedForSync, requestDeviceHistory } from "../api/deviceHandlers.js";
import { appServer } from "../api/AppServer.js";

export async function handleTextPacket(
  ws: any,
  message: any,
  messageController: MessageController,
  chatController: ChatController,
) {
  if (!message?.type || typeof message.senderDeviceId !== "string") return;
  const peerId = message.senderDeviceId;
  const scope = peerAccess(peerId);
  if (scope.mode === "none") return;

  if (message.type === "MESSAGE_INCOMING") {
    const { chatId, messageId } = message;
    if (typeof chatId === "string" && chatId && typeof messageId === "string" && messageId &&
        peerCanAccessChat(peerId, chatId) && isChatAllowedForSync(chatId)) {
      appServer.notify("message:receiving", { chatId, messageId, deviceId: peerId, receiving: true });
    }
    return;
  }

  if (message.type === "MESSAGE_TYPING") {
    const { chatId, typing } = message;
    if (typeof chatId === "string" && chatId && typeof typing === "boolean" &&
        peerCanAccessChat(peerId, chatId) && isChatAllowedForSync(chatId)) {
      appServer.notify("message:typing", { chatId, deviceId: peerId, typing });
    }
    return;
  }

  if (message.type === "SYNC_OFFER") {
    requestDeviceHistory(peerId);
    return;
  }

  if (message.type === "SYNC_REQUEST") {
    const requested = message.syncAllMessages === true ? null :
      new Set(Array.isArray(message.chatIds) ? message.chatIds : []);
    const nodes = await chatController.loadInitialData();
    const byId = new Map(nodes.map(node => [node.id, node]));
    for (const chat of nodes) {
      if (ws.readyState !== 1) return;
      if (chat.type !== "chat" || !isChatAllowedForSync(chat.id) || !peerCanAccessChat(peerId, chat.id) || (requested && !requested.has(chat.id))) continue;
      const ancestry = scope.mode === "all" ? [chat] : [{ id: chat.id, name: chat.name, type: "chat", parentId: null }];
      const visited = new Set([chat.id]);
      for (let parent = scope.mode === "all" ? chat.parentId : null; parent && !visited.has(parent);) {
        const node = byId.get(parent);
        if (!node) break;
        visited.add(parent);
        ancestry.unshift(node);
        parent = node.parentId;
      }
      for (let offset = 0; ; offset += 50) {
        const messages = await messageController.loadMessagesChunk(chat.id, 50, offset);
        if (ws.readyState !== 1) return;
        if (peerAccess(peerId).mode !== scope.mode || !peerCanAccessChat(peerId, chat.id)) return;
        for (const item of messages) FileManager.sendMessageFiles(ws, item.content, chat.id, true);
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
    if (typeof chatId !== "string" || !isChatAllowedForSync(chatId) || !peerCanAccessChat(peerId, chatId) ||
      !Array.isArray(nodes) || !Array.isArray(messages) || messages.length > 50) return;
    logDiagnostic("history.batch", messages.length + " messages");
    for (const node of nodes) {
      if (peerAccess(peerId).mode !== scope.mode || !peerCanAccessChat(peerId, chatId)) return;
      if (node?.id && ((node.id === chatId && node.type === "chat") || (scope.mode === "all" && node.type === "folder"))) {
        const incomingNode = scope.mode === "all" ? node : { id: chatId, name: node.name, type: "chat", parentId: null };
        await chatController.handleIncomingPacket({type:"NODE_SYNC", senderDeviceId, payload:{action:"CREATE",data:{node:incomingNode}}});
      }
    }
    for (const item of messages) {
      if (!peerCanAccessChat(peerId, chatId)) return;
      if (item?.chatId !== chatId) continue;
      await messageController.handleIncomingPacket({
        type:"MESSAGE_SYNC", senderDeviceId,
        payload:{action:"NEW_MESSAGE",data:{message:item,history:true},timestamp:Date.now()},
      });
    }
    return;
  }

  if (message.type === "FILE_REQUEST") {
    if (scope.mode === "all" && typeof message.fileId === "string") FileManager.sendMessageFiles(ws,{blocks:[{fileId:message.fileId}]});
    return;
  }

  if (message.type === "FILE_INCOMING") {
    if (scope.mode !== "all" && (!message.meta?.fileId || !peerCanAccessChat(peerId, message.meta.chatId))) return;
    const accepted = FileManager.expectFile(ws, { ...message.meta, deviceId: peerId });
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
    const action = message.payload?.action;
    const data = message.payload?.data;
    if (scope.mode !== "all" && action !== "NEW_MESSAGE") return;
    const chatId = action === "NEW_MESSAGE" ? data?.message?.chatId : data?.chatId;
    if ((scope.mode !== "all" && !peerCanAccessChat(peerId, chatId)) || !isChatAllowedForSync(chatId)) {
      console.log(
        `[Sync] Сообщение для чата ${chatId} пропущено по настройкам синхронизации`,
      );
      return;
    }
    const messageId = data?.message?.id;
    const reception = action === "NEW_MESSAGE" && !data?.history && typeof messageId === "string" && typeof chatId === "string"
      ? { chatId, messageId, deviceId: peerId }
      : undefined;
    if (reception) appServer.notify("message:receiving", { ...reception, receiving: true });
    try {
      await messageController.handleIncomingPacket(message);
    } finally {
      if (reception) appServer.notify("message:receiving", { ...reception, receiving: false });
    }
    return;
  }

  if (message.type === "NODE_SYNC" && scope.mode === "all") {
    await chatController.handleIncomingPacket(message);
  }
}

export async function handleBinaryPacket(ws: any, buffer: Buffer, peerId: string) {
  const savedMeta = FileManager.receiveBinary(ws, buffer, meta => peerAccess(peerId).mode === "all" || peerCanAccessChat(peerId, meta.chatId));
  const sender = ws.deviceId || "unknown-device";

  if (savedMeta) {
    console.log(
      `[Network] Файл ${savedMeta.fileName} от ${sender} успешно загружен в кэш.`,
    );
  }
}
