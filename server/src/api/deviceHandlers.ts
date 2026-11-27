// src/api/deviceHandlers.ts
import { searchForDevices } from "../network/DeviceDiscoverer.js";
import { appServer } from "./AppServer.js";
import { UserController } from "../controllers/UserController.js";
import { connectToPeer, broadcastText } from "../network/NetworkManager.js";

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

export function registerDeviceHandlers(userController: UserController) {
  appServer.register("device:list", () => userController.listDevices());
  appServer.register("device:approve", async (data) => {
    await userController.approveDevice(data.deviceId);
    return { success: true };
  });

  appServer.register("device:block", async (data) => {
    await userController.blockDevice(data.deviceId);
    return { success: true };
  });

  appServer.register("device:discover", async () => {
    searchForDevices();
    return { success: true };
  });

  appServer.register(
    "device:connect",
    async (data: { ip: string; port: number }) => {
      connectToPeer(data.ip, data.port);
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

  appServer.register("device:syncNow", async () => {
    broadcastText({
      type: "SYNC_REQUEST",
      syncAllMessages: currentTransferConfig.syncAllMessages,
      chatIds: currentTransferConfig.syncAllMessages
        ? null
        : currentTransferConfig.syncChatIds,
    });
    return { success: true };
  });
}
