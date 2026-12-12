import { groupFor, isGroupChat } from "../network/groupChats.js";
import { isChatAllowedForSync } from "../api/deviceHandlers.js";
import { retainedContent } from "../services/localRetention.js";
import { peerAccess, peerCanAccessChat } from "../network/peerAccess.js";
import fs from "fs";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { MessageDbService, validVersion, type ChecklistChange, type ChecklistVersion } from "../repositories/MessageRepository.js";
import { UserController } from "./UserController.js";
import { appServer } from "../api/AppServer.js";
import { notificationService } from "../services/NotificationService.js";

import { LEGACY_UPLOADS_DIR } from "../api/fileRoutes.js";
import { FileManager } from "../network/FileManager.js";
import { sendTextToDevice, activeDeviceSockets } from "../network/NetworkManager.js";

export type MessageAction =
  | "NEW_MESSAGE"
  | "EDIT_MESSAGE"
  | "DELETE_MESSAGE"
  | "READ_STATUS";

export interface MessageNetworkPacket {
  type: "MESSAGE_SYNC";
  senderDeviceId: string;
  payload: {
    action: MessageAction;
    data: any;
    timestamp: number;
  };
}

export class MessageController {
  constructor(
    private myDeviceId: string,
    private userController: UserController,
    private messageRepo: MessageDbService,
  ) {}

  // ==========================================
  // 1. ЛОКАЛЬНЫЕ ДЕЙСТВИЯ (ЧАТЫ)
  // ==========================================

  async setChecklistItem(change: ChecklistChange, peerId?: string, version?: ChecklistVersion) {
    if (!change || typeof change.chatId !== "string" || typeof change.messageId !== "string" ||
        typeof change.itemId !== "string" || typeof change.checked !== "boolean") throw Error("Неверный пункт списка");
    const { chatId, messageId, itemId, checked } = change;
    const sync = isChatAllowedForSync(chatId);
    const group = isGroupChat(chatId) ? groupFor(chatId) : undefined;
    if (peerId && (!sync || !peerCanAccessChat(peerId, chatId) || !validVersion(version) ||
        (version!.actor !== peerId && group?.owner !== peerId))) return;
    const saved = this.messageRepo.changeChecklist(change, this.myDeviceId, version);
    if (!saved) {
      if (!peerId) throw Error("Пункт списка больше недоступен");
      return;
    }
    appServer.notify("message:edited", { messageId, newContent: saved.content });
    if (!sync || (peerId && group?.owner !== this.myDeviceId)) return;
    for (const device of await this.userController.getAllTrustedDevices()) {
      if (device.deviceId !== peerId && peerCanAccessChat(device.deviceId, chatId)) {
        sendTextToDevice(device.deviceId, { type: "CHECKLIST_ITEM", chatId, messageId, itemId, checked, version: saved.version });
      }
    }
  }

  async setTyping(chatId: string, typing: boolean) {
    if (!isChatAllowedForSync(chatId)) return;
    for (const device of await this.userController.getAllTrustedDevices()) {
      if (peerCanAccessChat(device.deviceId, chatId)) {
        sendTextToDevice(device.deviceId, { type: "MESSAGE_TYPING", chatId, typing });
      }
    }
  }

  // Теперь метод принимает сформированный объект content (с массивом блоков)
  async sendMessage(chatId: string, content: any) {
    // Гарантируем наличие метки времени в контенте
    if (!content.createdAt) {
      content.createdAt = Date.now();
    }

    const message = await this.messageRepo.createMessage({
      chatId,
      senderId: this.myDeviceId,
      content,
    });

    appServer.notifyNewMessage(chatId, message);

    try {
      for (const device of await this.userController.getAllTrustedDevices()) {
        const socket = activeDeviceSockets.get(device.deviceId);
        if (socket && peerCanAccessChat(device.deviceId, chatId)) FileManager.sendMessageFiles(socket, content, chatId);
      }
      await this.broadcastMessageEvent("NEW_MESSAGE", { message });
    } catch (error) {
      console.warn("[Sync] Message saved locally; peer delivery failed:", error);
    }

    return message;
  }

  // Обновление работает с массивом контента, а не просто текстом
  async editMessage(messageId: string, newContent: any) {
    const original = await this.messageRepo.getMessageById(messageId);
    if (!original) throw new Error("Сообщение не найдено");
    if (original.senderId !== this.myDeviceId) {
      throw new Error("Можно редактировать только свои сообщения");
    }
    const updatedMessage = await this.messageRepo.updateMessage(
      messageId,
      newContent,
    );

    if (!updatedMessage) throw new Error("Сообщение не найдено");
    appServer.notify("message:edited", { messageId, newContent });
    try {
      for (const device of await this.userController.getAllTrustedDevices()) {
        const socket = activeDeviceSockets.get(device.deviceId);
        if (socket && !isGroupChat(updatedMessage.chatId) && peerAccess(device.deviceId).mode === "all" && peerCanAccessChat(device.deviceId, updatedMessage.chatId)) {
          FileManager.sendMessageFiles(socket, newContent, updatedMessage.chatId);
        }
      }
      await this.broadcastMessageEvent("EDIT_MESSAGE", { message: updatedMessage });
    } catch (error) {
      console.warn("[Sync] Message edit saved locally; peer delivery failed:", error);
    }

    return updatedMessage;
  }

  async deleteMessage(messageId: string, chatId: string) {
    await this.messageRepo.deleteMessage(messageId);

    await this.broadcastMessageEvent("DELETE_MESSAGE", { messageId, chatId });
    appServer.notify("message:deleted", { messageId, chatId });
  }

  async getMessageInChat(chatId: string, messageId: string) {
    const message = await this.messageRepo.getMessageById(messageId);
    return message?.chatId === chatId ? message : null;
  }

  async loadMessagesChunk(
    chatId: string,
    limit: number = 20,
    offset: number = 0,
  ) {
    return await this.messageRepo.getMessagesByChatId(chatId, limit, offset);
  }

  // ==========================================
  // 3. СЕТЕВЫЕ ДЕЙСТВИЯ (Входящие P2P пакеты)
  // ==========================================

  async handleIncomingPacket(packet: MessageNetworkPacket) {
    if (
      packet.type !== "MESSAGE_SYNC" ||
      packet.senderDeviceId === this.myDeviceId
    ) {
      return;
    }

    const isTrusted = await this.userController.isDeviceTrusted(
      packet.senderDeviceId,
    );
    if (!isTrusted) {
      console.warn(
        `[MessageController] Блокировка сообщений от недоверенного устройства: ${packet.senderDeviceId}`,
      );
      return;
    }

    try {
      const { action, data } = packet.payload;

      switch (action) {
        case "NEW_MESSAGE":
          {
            const { content, complete } = retainedContent(data.message.content);
            const saved = content && await this.messageRepo.saveRawMessage({ ...data.message, content });
            if (data.history) {
              if (saved) appServer.notifyNewMessage(data.message.chatId, { ...data.message, content });
              else if (content) {
                const merged = this.messageRepo.mergeChecklistHistory(data.message, content);
                if (merged) appServer.notify("message:edited", { messageId: data.message.id, newContent: merged });
              }
              break;
            }
            if (complete && !saved) break;
            appServer.notifyNewMessage(data.message.chatId, { ...data.message, transient: !complete });
          }
          if (!data.history && isGroupChat(data.message.chatId)) {
            const group = groupFor(data.message.chatId);
            if (group?.owner === this.myDeviceId && data.message.senderId === packet.senderDeviceId) {
              for (const peer of await this.userController.getAllTrustedDevices()) {
                if (peer.deviceId === packet.senderDeviceId || !group.peers.includes(peer.deviceId)) continue;
                const socket = activeDeviceSockets.get(peer.deviceId);
                if (socket) FileManager.sendMessageFiles(socket, data.message.content, data.message.chatId);
                sendTextToDevice(peer.deviceId, packet);
              }
            }
          }
          if (!data.history && (process.platform === "win32" || process.env.SNAPI_ANDROID_NOTIFICATION_TOKEN)) {
            const preview = data.message.content?.blocks?.find((block:any)=>block.type==="text")?.text;
            void notificationService.send({type:"message",title:"Новое сообщение в Snapi",body:typeof preview==="string" ? preview.slice(0,180) : "Получено вложение"}).catch(()=>{});
          }
          break;

        case "EDIT_MESSAGE":
          // Теперь ожидается поле content вместо text
          {
            const { content, complete } = retainedContent(data.message.content);
            const stored = await this.messageRepo.getMessageById(data.message.id);
            if (isGroupChat(stored?.chatId)) break;
            if (content && stored) {
              await this.messageRepo.updateMessage(data.message.id, content);
            }
            if (!complete) break;
          }
          appServer.notify("message:edited", {
            messageId: data.message.id,
            newContent: data.message.content,
          });
          break;

        case "DELETE_MESSAGE":
          if (isGroupChat((await this.messageRepo.getMessageById(data.messageId))?.chatId)) break;
          await this.messageRepo.deleteMessage(data.messageId);
          appServer.notify("message:deleted", {
            messageId: data.messageId,
            chatId: data.chatId,
          });
          break;

        case "READ_STATUS":
          await this.messageRepo.markAsRead(data.messageIds);
          appServer.notify("message:read", { messageIds: data.messageIds });
          break;
      }
    } catch (error: any) {
      console.error(
        "[MessageController] Ошибка обработки сетевого сообщения:",
        error,
      );
      appServer.notifyError("Ошибка синхронизации сообщений", error.message);
    }
  }

  // ==========================================
  // 4. ВНУТРЕННИЕ МЕТОДЫ
  // ==========================================

  private async broadcastMessageEvent(action: MessageAction, data: any) {
    const chatId = data.message?.chatId ?? data.chatId;
    if (isGroupChat(chatId) && action !== "NEW_MESSAGE") return;
    const packet: MessageNetworkPacket = {
      type: "MESSAGE_SYNC",
      senderDeviceId: this.myDeviceId,
      payload: {
        action,
        data,
        timestamp: Date.now(),
      },
    };

    const trustedDevices = await this.userController.getAllTrustedDevices();

    for (const device of trustedDevices) {
      if (action === "NEW_MESSAGE" ? !peerCanAccessChat(device.deviceId, data.message?.chatId) : peerAccess(device.deviceId).mode !== "all") continue;
      try {
        if (action === "NEW_MESSAGE") {
          sendTextToDevice(device.deviceId, {
            type: "MESSAGE_INCOMING",
            chatId: data.message.chatId,
            messageId: data.message.id,
          });
        }
        sendTextToDevice(device.deviceId, packet);
      } catch (error) {
        console.warn("[Sync] Peer delivery failed:", error);
      }
    }
  }

  async getFileForDownload(filePath: string) {
    // Разворачиваем полный путь к файлу в папке uploads
    const absolutePath = path.resolve(LEGACY_UPLOADS_DIR, filePath);

    if (!fs.existsSync(absolutePath)) {
      throw new Error(`Файл не найден на диске: ${filePath}`);
    }

    const fileBuffer = fs.readFileSync(absolutePath);
    const base64Data = fileBuffer.toString("base64");

    return {
      success: true,
      data: base64Data,
      size: fileBuffer.length,
    };
  }
}
