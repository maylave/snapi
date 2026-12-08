import { onMounted, onUnmounted, watch } from "vue";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useSettingsStore } from "@/stores/settings";
import { interfaceScale } from "@/utils/interfaceScale";

export function useInterfaceScale() {
  const settings = useSettingsStore();
  let webview = isTauri() ? getCurrentWebview() : undefined;
  if (webview && webview.label !== "main") return;
  if (/Android|iPhone|iPad/i.test(navigator.userAgent)) webview = undefined;

  const root = document.documentElement;
  let requested = 100;
  let applied: number | undefined;
  let applying = false;
  let active = true;

  async function apply() {
    requested = interfaceScale(settings.values.ui_scale_auto !== false, Number(settings.values.ui_scale ?? 100));
    if (applying) return;
    applying = true;
    try {
      while (active && applied !== requested) {
        const value = requested;
        if (webview) {
          try {
            await webview.setZoom(value / 100);
          } catch {
            webview = undefined;
          }
        }
        if (!webview && active) {
          root.style.zoom = String(value / 100);
          root.style.setProperty("--snapi-viewport-height", "calc(100dvh / " + (value / 100) + ")");
        }
        applied = value;
      }
    } finally {
      applying = false;
    }
  }

  watch(() => [settings.values.ui_scale_auto, settings.values.ui_scale], apply);
  onMounted(() => {
    void apply();
    window.addEventListener("resize", apply);
    window.addEventListener("focus", apply);
  });
  onUnmounted(() => {
    active = false;
    window.removeEventListener("resize", apply);
    window.removeEventListener("focus", apply);
    if (!webview) {
      root.style.removeProperty("zoom");
      root.style.removeProperty("--snapi-viewport-height");
    }
  });
}
