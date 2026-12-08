import { getLocalRetention, setLocalRetention } from "../services/localRetention.js";
import { peerAccess, setPeerAccess } from "../network/peerAccess.js";
// src/api/deviceHandlers.ts
import { getDiagnostics, logDiagnostic } from "../services/diagnostics.js";
import { setTimeout as delay } from "node:timers/promises";
import type { WebSocket } from "ws";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { networkInterfaces } from "node:os";
import { searchForDevices, listNearbyDevices } from "../network/DeviceDiscoverer.js";
import { appServer } from "./AppServer.js";
import { chatsReferencingFile } from "../repositories/MessageRepository.js";
import { isGroupChat } from "../network/groupChats.js";
import { peerCanAccessChat } from "../network/peerAccess.js";
import { UserController } from "../controllers/UserController.js";
import { connectToPeer, activeDeviceSockets, activeTransferAt, sendTextToDevice } from "../network/NetworkManager.js";

export interface DeviceTransferConfig {
  syncAllMessages: boolean;
  syncChatIds: string[];
  fileLimitEnabled: boolean;
  maxFileSizeMb: number;
}

let currentTransferConfig: DeviceTransferConfig = {
  syncAllMessages: true,
  syncChatIds: [],
  fileLimitEnabled: true,
  maxFileSizeMb: 100,
};

export function isChatAllowedForSync(chatId?: string): boolean {
  if (chatId?.startsWith("group-")) return true;
  const cfg = getDeviceTransferConfig();
  if (cfg.syncAllMessages) return true;
  if (!chatId) return false;
  return cfg.syncChatIds.includes(chatId);
}

export function getDeviceTransferConfig(): DeviceTransferConfig {
  return currentTransferConfig;
}

export function registerDeviceHandlers(userController: UserController, getPeerPort: () => number | undefined, onTrustChange: (id:string, trusted:boolean) => void, myDeviceId: string, createContactChat: (id: string, name: string) => Promise<void>, identifyPeer: (socket: WebSocket) => string | undefined, getDeviceHostname: (id: string) => string | undefined) {
  appServer.register("device:list", async () => (await userController.listDevices()).map(device => ({
    ...device, hostname: getDeviceHostname(device.deviceId), access: peerAccess(device.deviceId), connected: activeDeviceSockets.get(device.deviceId)?.readyState === 1,
    transferring: device.status === "trusted" && Date.now() - (activeTransferAt.get(activeDeviceSockets.get(device.deviceId)!) ?? 0) < 4500,
  })));
  appServer.register("device:access:set", async (data) => {
    if (!data || typeof data.deviceId !== "string" ||
        !["none", "all", "chat"].includes(data.mode) ||
        ![0, 15, 60, 480].includes(data.minutes) ||
        (data.mode === "chat" && (typeof data.chatId !== "string" || !/^[a-z0-9_-]{1,128}$/i.test(data.chatId)))) {
      throw new Error("Проверьте параметры доступа.");
    }
    if (!(await userController.isDeviceTrusted(data.deviceId))) throw new Error("Устройство ещё не подтверждено.");
    setPeerAccess(data.deviceId, {
      mode: data.mode,
      chatId: data.mode === "chat" ? data.chatId : undefined,
      expiresAt: data.minutes ? Date.now() + data.minutes * 60_000 : undefined,
    });
    if (data.mode !== "none") {
      requestDeviceHistory(data.deviceId);
      sendTextToDevice(data.deviceId, { type: "SYNC_OFFER" });
    }
    return { success: true };
  });
  appServer.register("device:retention:get", getLocalRetention);
  appServer.register("device:retention:set", setLocalRetention);
  appServer.register("device:relationship:set", async (data) => {
    if (!data || !["personal", "contact"].includes(data.kind) || typeof data.deviceId !== "string") {
      throw new Error("Выберите способ подключения.");
    }
    const device = (await userController.listDevices()).find(item => item.deviceId === data.deviceId);
    if (!device || device.status === "blocked") throw new Error("Устройство пока недоступно.");
    const id = device.deviceId;
    let chatId: string | undefined;
    if (data.kind === "contact") {
      chatId = "contact-" + createHash("sha256").update([myDeviceId, id].sort().join(":")).digest("hex");
      await createContactChat(chatId, id);
      setPeerAccess(id, { mode: "chat", chatId });
    }
    if (device.status !== "trusted") {
      await userController.approveDevice(id);
      onTrustChange(id, true);
    }
    if (data.reply !== true) sendTextToDevice(id, { type: "PEER_INVITE", contact: data.kind === "contact" });
    if (chatId) {
      requestDeviceHistory(id);
      sendTextToDevice(id, { type: "SYNC_OFFER" });
    }
    return { chatId };
  });
  appServer.register("device:nearby", listNearbyDevices);
  appServer.register("device:logs", getDiagnostics);
  appServer.register("device:diagnostics", () => ({
    peerPort: getPeerPort(),
    addresses: Object.values(networkInterfaces()).flat().flatMap(item =>
      item && !item.internal && item.family === "IPv4" ? [item.address] : []),
  }));
  appServer.register("device:approve", async (data) => {
    await userController.approveDevice(data.deviceId);
    onTrustChange(data.deviceId,true);
    return { success: true };
  });

  appServer.register("device:block", async (data) => {
    await userController.blockDevice(data.deviceId);
    setPeerAccess(data.deviceId, { mode: "none" });
    onTrustChange(data.deviceId,false);
    return { success: true };
  });

  appServer.register("device:discover", async () => {
    logDiagnostic("discovery.request");
    searchForDevices();
    return { success: true };
  });

  appServer.register(
    "device:connect",
    async (data: { ip: string; port: number }) => {
      if (!data || !isIP(data.ip) || !Number.isInteger(data.port) || data.port < 1 || data.port > 65535) {
        throw new Error("Введите IP-адрес и порт устройства.");
      }
      const socket = await connectToPeer(data.ip, data.port);
      for (let attempt = 0; attempt < 30; attempt++) {
        const id = identifyPeer(socket);
        if (id) {
          const device = (await userController.listDevices()).find(item => item.deviceId === id);
          if (device) return { success: true, device };
        }
        await delay(50);
      }
      return { success: true };
    },
  );

  appServer.register(
    "device:config:update",
    async (data: Partial<DeviceTransferConfig>) => {
      currentTransferConfig = {
        ...currentTransferConfig,
        ...data,
      };
      return { success: true, config: currentTransferConfig };
    },
  );

  appServer.register("file:recover", async (data: {fileId:string}) => {
    if (!data || typeof data.fileId !== "string" || !/^[0-9a-f-]{36}$/i.test(data.fileId)) throw Error("Неверный файл");
    const chats = chatsReferencingFile(data.fileId);
    let requested = 0;
    for (const device of await userController.getAllTrustedDevices()) {
      if (activeDeviceSockets.get(device.deviceId)?.readyState !== 1) continue;
      const chatId = chats.find(id => isChatAllowedForSync(id) && peerCanAccessChat(device.deviceId, id));
      if (!chatId || (!isGroupChat(chatId) && peerAccess(device.deviceId).mode !== "all")) continue;
      sendTextToDevice(device.deviceId, { type: "FILE_REQUEST", fileId: data.fileId, chatId });
      requested++;
    }
    logDiagnostic("attachment.recover", requested + " peers");
    return {requested};
  });

  appServer.register("device:syncNow", async () => {
    const trustedDevices = await userController.getAllTrustedDevices();
    const connected = trustedDevices.filter(device => activeDeviceSockets.get(device.deviceId)?.readyState === 1);
    if (!connected.length) throw new Error("Нет подключённых доверенных устройств. Сначала разрешите подключение на обоих устройствах.");
    for (const device of connected) requestDeviceHistory(device.deviceId);
    return { success: true };
  });
}

export function requestDeviceHistory(deviceId: string) {
  const scope = peerAccess(deviceId);
  if (scope.mode === "none") return;
  logDiagnostic("history.request");
  sendTextToDevice(deviceId, {
    type: "SYNC_REQUEST",
    syncAllMessages: scope.mode === "all" && currentTransferConfig.syncAllMessages,
    chatIds: scope.mode === "chat" ? [scope.chatId] : currentTransferConfig.syncChatIds,
  });
}
