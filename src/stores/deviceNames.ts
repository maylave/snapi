import { onScopeDispose, reactive, watch } from "vue";
import { defineStore } from "pinia";
import { api } from "@/api/client";

export const useDeviceNamesStore = defineStore("device-names", () => {
  const names = reactive(new Map<string, string>());

  watch(api.status, async (status, _, onCleanup) => {
    if (status !== "open") return;
    let active = true;
    const updated = new Set<string>();
    const stop = api.on("device:online", ({ device }) => {
      const name = device.hostname?.trim();
      if (!name) return;
      updated.add(device.deviceId);
      names.set(device.deviceId, name);
    });
    onCleanup(() => {
      active = false;
      stop();
    });

    try {
      const devices = await api.request("device:list");
      if (!active) return;
      for (const device of devices) {
        const name = device.hostname?.trim();
        if (name && !updated.has(device.deviceId)) names.set(device.deviceId, name);
      }
    } catch {
      // Device names can still arrive through device:online.
    }
  }, { immediate: true });

  onScopeDispose(() => names.clear());

  function remember(deviceId: string, hostname?: string) {
    const name = hostname?.trim();
    if (name) names.set(deviceId, name);
  }

  function label(deviceId?: string) {
    if (!deviceId) return "Неизвестное устройство";
    return names.get(deviceId) ?? "Устройство " + deviceId.slice(-6).toUpperCase();
  }

  return { label, remember };
});
