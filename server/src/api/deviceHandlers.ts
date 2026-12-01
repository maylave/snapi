// src/api/deviceHandlers.ts
import { getDiagnostics, logDiagnostic } from "../services/diagnostics.js";
import { isIP } from "node:net";
import { networkInterfaces } from "node:os";
import { searchForDevices, listNearbyDevices } from "../network/DeviceDiscoverer.js";
import { appServer } from "./AppServer.js";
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

export function getDeviceTransferConfig(): DeviceTransferConfig {
  return currentTransferConfig;
}

export function registerDeviceHandlers(userController: UserController, getPeerPort: () => number | undefined, onTrustChange: (id:string, trusted:boolean) => void) {
  appServer.register("device:list", async () => (await userController.listDevices()).map(device => ({
    ...device, connected: activeDeviceSockets.get(device.deviceId)?.readyState === 1,
    transferring: device.status === "trusted" && Date.now() - (activeTransferAt.get(activeDeviceSockets.get(device.deviceId)!) ?? 0) < 4500,
  })));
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
      await connectToPeer(data.ip, data.port);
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
    let requested=0;
    for (const device of await userController.getAllTrustedDevices()) {
      if (activeDeviceSockets.get(device.deviceId)?.readyState !== 1) continue;
      sendTextToDevice(device.deviceId,{type:"FILE_REQUEST",fileId:data.fileId});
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
  logDiagnostic("history.request");
  sendTextToDevice(deviceId, {
    type: "SYNC_REQUEST",
    syncAllMessages: currentTransferConfig.syncAllMessages,
    chatIds: currentTransferConfig.syncAllMessages ? null : currentTransferConfig.syncChatIds,
  });
}
