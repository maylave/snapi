import { defineAsyncComponent, watch } from "vue";
import { EDITOR_HOTKEY } from "@/config/hotkeys";
import { api } from "@/api/client";
import { globalHotkeyRegistry } from "@/services/plugins/HotkeyRegistry";
import { catalog, enabled } from "@/services/plugins/catalog";
import type { useModalStore } from "@/stores/appModal";

export const PEER_RELATIONSHIP_ID = "peer-relationship";

type ModalStore = ReturnType<typeof useModalStore>;

type DeviceInvitation = {
  deviceId: string;
  name: string;
  contact: boolean;
  reply: true;
};

export function registerPluginModals(store: ModalStore) {
  for (const plugin of catalog) {
    const modal = plugin.modal;
    if (!modal) continue;

    const { id, load, action, key } = modal;
    watch(
      () => enabled(plugin),
      (isEnabled) => {
        if (!isEnabled) {
          globalHotkeyRegistry.unregister(action);
          if (action === "toggle_editor") globalHotkeyRegistry.unregister("toggle_editor_quick");
          store.unregister(id);
          return;
        }

        store.register({ id, component: defineAsyncComponent(load) });
        globalHotkeyRegistry.register({
          action,
          label: plugin.name,
          key,
          alt: true,
          callback: () => store.toggle(id),
        });
        if (action === "toggle_editor") {
          globalHotkeyRegistry.register({
            ...EDITOR_HOTKEY,
            callback: () => store.toggle(id),
          });
        }
      },
      { immediate: true },
    );
  }
}

export function listenForDeviceInvitations(store: ModalStore) {
  let pending: DeviceInvitation | undefined;

  function showInvitation() {
    if (store.activeId || !pending) return;
    const invitation = pending;
    pending = undefined;
    store.open(PEER_RELATIONSHIP_ID, invitation);
  }

  api.on("device:invitation", ({ device, contact }) => {
    const activeDevice = store.payload as { deviceId?: string } | null;
    if (store.isOpen(PEER_RELATIONSHIP_ID) && activeDevice?.deviceId === device.deviceId) {
      return;
    }

    pending = {
      deviceId: device.deviceId,
      name: device.hostname || "Устройство " + device.deviceId.slice(-6),
      contact,
      reply: true,
    };
    showInvitation();
  });

  watch(() => store.activeId, showInvitation);
}
