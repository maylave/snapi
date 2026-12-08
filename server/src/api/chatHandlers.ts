import { appServer } from "./AppServer.js";
import { ChatController } from "../controllers/ChatController.js";

import { createGroup } from "../network/groupChats.js";
import type { UserController } from "../controllers/UserController.js";

export function registerChatHandlers(chatController: ChatController, devices: UserController, myDeviceId: string) {
  appServer.register("chat:group:create", async data => {
    const name = typeof data?.name === "string" ? data.name.trim() : "";
    const ids: unknown[] = data?.deviceIds;
    if (!name || name.length > 100 || !Array.isArray(ids) || !ids.length || ids.length > 100) {
      throw new Error("Укажите название и выберите до 100 доверенных устройств.");
    }
    const trusted = new Set((await devices.getAllTrustedDevices()).map(device => device.deviceId));
    const peers = [...new Set(ids)];
    if (!peers.every((id): id is string => typeof id === "string" && id !== myDeviceId && trusted.has(id))) {
      throw new Error("В группу можно добавить только доверенные устройства.");
    }
    return createGroup(name, myDeviceId, peers);
  });
  appServer.register("chat:load", async () => {
    return await chatController.loadInitialData();
  });

  appServer.register("chat:create", async (data) => {
    // Защита от пустой строки для foreign key в SQLite
    const parentId =
      data.parentId && data.parentId.trim() !== "" ? data.parentId : null;

    return await chatController.createNode(
      parentId,
      data.type,
      data.name,
      data.metadata,
    );
  });

  // Обновление папки/чата (метаданные, свернутость, название)
  appServer.register("chat:update", async (data) => {
    await chatController.editNode(data.id, data.updates);
    return { success: true };
  });

  // Перемещение через Drag & Drop
  appServer.register("chat:move", async (data) => {
    const newParentId =
      data.newParentId && data.newParentId.trim() !== ""
        ? data.newParentId
        : null;
    await chatController.moveNode(data.id, newParentId);
    return { success: true };
  });

  appServer.register("chat:delete", async (data) => {
    await chatController.deleteNode(data.id);
    return { success: true };
  });
}
