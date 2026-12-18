import { storageSnapshot, setStorageLimit, clearStorage, listStorage, deleteStorageItems } from "../services/profileStorage.js";
import { attachmentFolder, setAttachmentFolder, transferFailures } from "../services/attachmentStorage.js";
import { getLocalRetention, setLocalRetention } from "../services/localRetention.js";
import { peerAccess, setPeerAccess } from "../network/peerAccess.js";
// src/api/deviceHandlers.ts
import { getDiagnostics, logDiagnostic } from "../services/diagnostics.js";
import { setTimeout as delay } from "node:timers/promises";
import type { WebSocket } from "ws";
import { createHash } from "node:crypto";
import { BlockList, isIP } from "node:net";
import { lookup } from "node:dns/promises";
import { hostname, networkInterfaces } from "node:os";
import { searchForDevices, listNearbyDevices } from "../network/DeviceDiscoverer.js";
import { appServer } from "./AppServer.js";
import { chatsReferencingFile } from "../repositories/MessageRepository.js";
import { isGroupChat } from "../network/groupChats.js";
import { peerCanAccessChat } from "../network/peerAccess.js";
import { UserController } from "../controllers/UserController.js";
import { connectToPeer, activeDeviceSockets, activeTransferAt, sendTextToDevice } from "../network/NetworkManager.js";

const tailscaleAddresses = new BlockList();
tailscaleAddresses.addSubnet("100.64.0.0", 10, "ipv4");
tailscaleAddresses.addSubnet("fd7a:115c:a1e0::", 48, "ipv6");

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
  appServer.register("storage:list", async data => listStorage(data?.category, data?.offset));
  appServer.register("storage:delete", async data => {
    const { deletedMessages, deleted, failed } = deleteStorageItems(data?.category, data?.ids);
    for (const message of deletedMessages) appServer.notify("message:deleted", message);
    return { deleted, failed };
  });
  appServer.register("storage:stats", async () => storageSnapshot());
  appServer.register("storage:limit", async data => {
    setStorageLimit(data?.limitBytes);
    return storageSnapshot();
  });
  appServer.register("storage:clear", async data => {
    const snapshot = clearStorage(data?.category);
    if (data?.category === "messages") appServer.notify("storage:messages-cleared", {});
    return snapshot;
  });
  appServer.register("attachment:folder:get", async () => ({ directory: attachmentFolder() }));
  appServer.register("attachment:folder:set", async data => ({ directory: setAttachmentFolder(data?.directory) }));
  appServer.register("attachment:failures", async () => transferFailures());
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
    deviceId: myDeviceId,
    hostname: hostname(),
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

  appServer.register("device:forget", async (data) => {
    const id = data?.deviceId;
    if (typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) || id === myDeviceId) {
      throw new Error("Некорректный код устройства.");
    }

    setPeerAccess(id, { mode: "none" });
    await userController.forgetDevice(id);
    const socket = activeDeviceSockets.get(id);
    try {
      onTrustChange(id, false);
    } finally {
      socket?.close();
    }
    return { success: true };
  });

  appServer.register("device:discover", async () => {
    logDiagnostic("discovery.request");
    searchForDevices();
    return { success: true };
  });

  appServer.register("device:connect", async (data: {
    ip?: string; port?: number; name?: string; deviceId?: string; addresses?: string[]; tailscaleHost?: string;
  }) => {
    const tailscaleHost = typeof data?.tailscaleHost === "string" ? data.tailscaleHost.trim().toLowerCase() : "";
    const name = !tailscaleHost && typeof data?.name === "string" ? data.name.trim().toLowerCase() : "";
    const expected = typeof data?.deviceId === "string" && /^[0-9a-f-]{36}$/i.test(data.deviceId) ? data.deviceId : undefined;
    if (data?.deviceId && !expected) throw new Error("Некорректный код устройства.");
    let discovered = listNearbyDevices().filter(peer => expected ? peer.deviceId === expected :
      !!name && [peer.hostname, peer.username].some(value => value?.toLowerCase() === name));
    if (name && !discovered.length) {
      searchForDevices();
      for (let attempt = 0; attempt < 8 && !discovered.length; attempt++) {
        await delay(250);
        discovered = listNearbyDevices().filter(peer =>
          [peer.hostname, peer.username].some(value => value?.toLowerCase() === name));
      }
    }
    if (name && discovered.length !== 1) throw new Error(discovered.length
      ? "Найдено несколько устройств с этим именем. Используйте QR-код."
      : "Устройство с таким именем не обнаружено. Проверьте, что Snapi открыт на обоих устройствах.");
    const id = expected ?? discovered[0]?.deviceId;
    const known = id && activeDeviceSockets.get(id);
    if (known && known.readyState === 1) {
      const device = (await userController.listDevices()).find(item => item.deviceId === id);
      if (device) return { success: true, device, endpoint: known.url || undefined };
    }
    const candidates = new Map<string, {ip: string; port: number}>();
    function add(ip: unknown, port: unknown) {
      if (typeof ip !== "string" || !isIP(ip) || typeof port !== "number" ||
          !Number.isInteger(port) || port < 1 || port > 65535) return;
      candidates.set(ip + "/" + port, {ip, port});
    }
    if (tailscaleHost) {
      if (!Number.isInteger(data.port) || data.port! < 1 || data.port! > 65535) throw new Error("Введите P2P-порт второго Snapi.");
      if (!isIP(tailscaleHost) && !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(tailscaleHost)) {
        throw new Error("Введите IP Tailscale или имя MagicDNS.");
      }
      const resolved = isIP(tailscaleHost) ? [{ address: tailscaleHost, family: isIP(tailscaleHost) }] :
        await lookup(tailscaleHost, { all: true }).catch(() => []);
      for (const { address, family } of resolved) {
        if (tailscaleAddresses.check(address, family === 6 ? "ipv6" : "ipv4")) add(address, data.port);
      }
      if (!candidates.size) throw new Error("Адрес Tailscale не найден. Проверьте подключение к VPN и имя MagicDNS.");
    } else {
      for (const peer of discovered) for (const address of peer.addresses) add(address, peer.port);
      add(data?.ip, data?.port);
      if (Array.isArray(data?.addresses)) for (const address of data.addresses.slice(0, 8)) add(address, data.port);
    }
    if (!candidates.size) throw new Error("Введите имя в сети или IP-адрес и порт.");
    let winner: Awaited<ReturnType<typeof connectToPeer>> | undefined;
    try {
      return await Promise.any([...candidates.values()].slice(0, 8).map(async ({ip, port}) => {
        const socket = await connectToPeer(ip, port);
        try {
          for (let attempt = 0; attempt < 40 && !winner; attempt++) {
            const peerId = identifyPeer(socket);
            if (peerId && id && peerId !== id) break;
            if (peerId) {
              const device = (await userController.listDevices()).find(item => item.deviceId === peerId);
              if (device && !winner && activeDeviceSockets.get(peerId)?.readyState === 1) {
                winner = socket;
                return { success: true, device, endpoint: "ws://" + (ip.includes(":") ? "[" + ip + "]" : ip) + ":" + port };
              }
            }
            await delay(50);
          }
          throw new Error("No matching Snapi device");
        } finally { if (winner !== socket) socket.close(); }
      }));
    } catch { throw new Error("Ни один адрес не ответил. Проверьте, что Snapi запущен, сеть не изолирует устройства, а брандмауэр разрешает Snapi."); }
  });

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
