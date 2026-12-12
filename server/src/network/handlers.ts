import { chatsReferencingFile } from "../repositories/MessageRepository.js";
import { handleHistorySearch } from "./historySearch.js";
import { acceptGroup, groupFor, isGroupChat } from "./groupChats.js";
import { peerAccess, peerCanAccessChat } from "./peerAccess.js";
// handlers.ts
import { logDiagnostic } from "../services/diagnostics.js";
import { recordPeerTraffic } from "./NetworkManager.js";
import { activeDeviceSockets } from "./NetworkManager.js";
import { recordTransferFailure } from "../services/attachmentStorage.js";
import { FileManager, isFileSizeAllowed } from "./FileManager.js";
import { MessageController } from "../controllers/MessageController.js";
import { ChatController } from "../controllers/ChatController.js";
import { isChatAllowedForSync, requestDeviceHistory } from "../api/deviceHandlers.js";
import { appServer } from "../api/AppServer.js";

export async function handleTextPacket(
  ws: any,
  message: any,
  messageController: MessageController,
  chatController: ChatController,
  getDeviceHostname: (id: string) => string | undefined,
) {
  if (!message?.type || typeof message.senderDeviceId !== "string") return;
  const peerId = message.senderDeviceId;
  if (handleHistorySearch(ws, peerId, message)) return;
  const scope = peerAccess(peerId);
  if (message.type === "GROUP_INVITE") {
    acceptGroup(peerId, message.chatId, message.name);
    return;
  }

  if (message.type === "MESSAGE_INCOMING") {
    const { chatId, messageId } = message;
    if (typeof chatId === "string" && chatId && typeof messageId === "string" && messageId &&
        peerCanAccessChat(peerId, chatId) && isChatAllowedForSync(chatId)) {
      appServer.notify("message:receiving", { chatId, messageId, deviceId: peerId, receiving: true });
    }
    return;
  }

  if (message.type === "CHECKLIST_ITEM") {
    if (activeDeviceSockets.get(peerId) === ws) await messageController.setChecklistItem(message, peerId, message.version);
    return;
  }

  if (message.type === "MESSAGE_TYPING") {
    const { chatId, typing } = message;
    if (typeof chatId === "string" && chatId && typeof typing === "boolean" &&
        peerCanAccessChat(peerId, chatId) && isChatAllowedForSync(chatId)) {
      appServer.notify("message:typing", { chatId, deviceId: peerId, hostname: getDeviceHostname(peerId), typing });
    }
    return;
  }

  if (message.type === "SYNC_OFFER") {
    if (scope.mode !== "none") requestDeviceHistory(peerId);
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
      const includeParents = scope.mode === "all" && !isGroupChat(chat.id);
      if (isGroupChat(chat.id) && (!requested?.has(chat.id) || groupFor(chat.id)?.owner === peerId)) continue;
      const ancestry: { id: string; name: string; type: string; parentId: string | null }[] = includeParents ? [chat] : [{ id: chat.id, name: chat.name, type: "chat", parentId: null }];
      const visited = new Set([chat.id]);
      for (let parent = includeParents ? chat.parentId : null; parent && !visited.has(parent);) {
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
        for (const item of messages) if (item) FileManager.sendMessageFiles(ws, item.content, chat.id, true);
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
    if (isGroupChat(chatId) && groupFor(chatId)?.owner !== peerId) return;
    logDiagnostic("history.batch", messages.length + " messages");
    for (const node of isGroupChat(chatId) ? [] : nodes) {
      if (peerAccess(peerId).mode !== scope.mode || !peerCanAccessChat(peerId, chatId)) return;
      if (node?.id && !isGroupChat(node.id) && ((node.id === chatId && node.type === "chat") || (scope.mode === "all" && node.type === "folder"))) {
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
    if (typeof message.fileId !== "string" || !/^[0-9a-f-]{36}$/i.test(message.fileId)) return;
    const chatId = chatsReferencingFile(message.fileId).find(id =>
      (message.chatId === undefined || message.chatId === id) &&
      (isGroupChat(id) ? message.chatId === id : scope.mode === "all") &&
      isChatAllowedForSync(id) && peerCanAccessChat(peerId, id));
    if (chatId) FileManager.sendMessageFiles(ws, { blocks: [{ fileId: message.fileId }] }, chatId);
    return;
  }

  if (message.type === "FILE_DECISION" || message.type === "FILE_RECEIPT") {
    FileManager.handleDecision(ws, message, chatId => !!chatId && isChatAllowedForSync(chatId) && peerCanAccessChat(peerId, chatId));
    return;
  }
  if (message.type === "FILE_REJECTED") {
    FileManager.legacyRejected(message.fileName, peerId, message.reason);
    return;
  }
  if (message.type === "FILE_OFFER") {
    const meta = message.meta;
    if (typeof meta?.fileId !== "string" || !/^[0-9a-f-]{36}$/i.test(meta.fileId) ||
        typeof meta.fileName !== "string" || !Number.isSafeInteger(meta.fileSize) || meta.fileSize < 0 ||
        typeof meta.chatId !== "string") return;
    const allowed = peerCanAccessChat(peerId, meta.chatId) && isChatAllowedForSync(meta.chatId);
    const decision = !allowed ? "access" : FileManager.hasFile(meta.fileId, meta.fileSize) ? "cached" :
      !isFileSizeAllowed(meta.fileSize).allowed || meta.fileSize > 100 * 1024 * 1024 ? "size" : "want";
    if (decision === "size" || decision === "access") recordTransferFailure({
      fileId: meta.fileId, fileName: meta.fileName.slice(0, 240), direction: "download", deviceId: peerId,
      chatId: meta.chatId, reason: decision === "size" ? "Файл превышает лимит приёма." : "Доступ к чату ограничен.",
    });
    ws.send(JSON.stringify({ type: "FILE_DECISION", fileId: meta.fileId, chatId: meta.chatId, decision }));
    return;
  }

  if (message.type === "FILE_INCOMING") {
    const chatId = message.meta?.chatId;
    if ((typeof chatId === "string" && !isChatAllowedForSync(chatId)) ||
        ((isGroupChat(chatId) || scope.mode !== "all") && (!message.meta?.fileId || !peerCanAccessChat(peerId, chatId)))) {
      if (message.meta?.negotiated) {
        ws.send(JSON.stringify({ type: "FILE_RECEIPT", fileId: message.meta.fileId, chatId, decision: "error" }));
      } else if (typeof message.meta?.fileName === "string") {
        ws.send(JSON.stringify({ type: "FILE_REJECTED", fileName: message.meta.fileName.slice(0, 240), reason: "ACCESS_DENIED" }));
      }
      return;
    }
    const accepted = FileManager.expectFile(ws, { ...message.meta, deviceId: peerId });
    if (!accepted && message.meta?.negotiated) {
      ws.send(JSON.stringify({ type: "FILE_RECEIPT", fileId: message.meta.fileId, chatId, decision: "error" }));
    } else if (!accepted) {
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
    const chatId = data?.message?.chatId ?? data?.chatId;
    if (isGroupChat(chatId)) {
      const group = groupFor(chatId);
      if (!group || !peerCanAccessChat(peerId, chatId) || action !== "NEW_MESSAGE" || data.history) return;
      const { id, senderId } = data.message;
      if (typeof senderId !== "string" || typeof id !== "string" ||
          !id.startsWith(senderId + "-") || !/^\d+$/.test(id.slice(senderId.length + 1))) return;
      if (group.owner !== peerId && senderId !== peerId) return;
    }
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
    if (isGroupChat(message.payload?.data?.node?.id ?? message.payload?.data?.id) ||
        isGroupChat(message.payload?.data?.newParentId)) return;
    await chatController.handleIncomingPacket(message);
  }
}

export async function handleBinaryPacket(ws: any, buffer: Buffer, peerId: string, myDeviceId: string) {
  const savedMeta = FileManager.receiveBinary(ws, buffer, meta => isGroupChat(meta.chatId) ? peerCanAccessChat(peerId, meta.chatId) : peerAccess(peerId).mode === "all" || peerCanAccessChat(peerId, meta.chatId));
  const sender = ws.deviceId || "unknown-device";

  if (savedMeta?.negotiated && savedMeta.fileId && isGroupChat(savedMeta.chatId)) {
    const group = groupFor(savedMeta.chatId);
    if (group?.owner === myDeviceId) {
      for (const id of group.peers) {
        const socket = activeDeviceSockets.get(id);
        if (id !== peerId && socket) FileManager.sendMessageFiles(socket, { blocks: [{ fileId: savedMeta.fileId }] }, savedMeta.chatId, savedMeta.quiet);
      }
    }
  }
  if (savedMeta) {
    console.log(
      `[Network] Файл ${savedMeta.fileName} от ${sender} успешно загружен в кэш.`,
    );
  }
}
