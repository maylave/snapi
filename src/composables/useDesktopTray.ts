import { onMounted, onUnmounted, watch } from "vue";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { api } from "@/api/client";

export function useDesktopTray() {
  if (!isTauri() || !/Windows/i.test(navigator.userAgent) || getCurrentWebviewWindow().label !== "main") return;
  const cleanup: UnlistenFn[] = [];
  let active = true;
  let exiting = false;
  let checked = false;

  function sync(enabled: boolean, connected = api.status.value === "open") {
    checked = enabled;
    void invoke("sync_tray_notifications", { checked, connected }).catch(() => {});
  }

  async function refresh() {
    try {
      sync((await api.request("settings:notifications:get")).enabled);
    } catch {
      sync(checked, false);
    }
  }

  async function addListener<T>(event: string, handler: (payload: T) => void) {
    const stop = await listen<T>(event, ({ payload }) => handler(payload));
    if (active) cleanup.push(stop);
    else stop();
  }

  watch(api.status, status => {
    if (status === "open") void refresh();
    else sync(checked, false);
  });

  onMounted(() => {
    cleanup.push(api.on("settings:notifications:changed", ({ enabled }) => sync(enabled)));
    if (api.status.value === "open") void refresh();
    void addListener<boolean>("tray-notifications", async enabled => {
      try {
        await api.request("settings:notifications:update", { enabled });
      } catch {
        await refresh();
      }
    }).catch(() => {});
    void addListener("tray-quit", async () => {
      if (exiting) return;
      exiting = true;
      if (api.status.value === "open") {
        await api.request("app:stop-backend", undefined, 1200).catch(() => {});
      }
      await invoke("finish_tray_exit").catch(() => { exiting = false; });
    }).catch(() => {});
  });

  onUnmounted(() => {
    active = false;
    cleanup.forEach(stop => stop());
  });
}
