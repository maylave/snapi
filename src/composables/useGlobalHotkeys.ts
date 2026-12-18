import { onMounted, onUnmounted } from "vue";
import { useSettingsStore } from "@/stores/settings";
import { useMessagesStore } from "@/stores/messages";
import { useAppStore } from "@/stores/appLayout";
import { useNodeStore } from "@/stores/node";
import { useModalStore } from "@/stores/appModal";
import { useAppLockStore } from "@/stores/appLock";
import { CREATE_NAVIGATION_NODE, DEFAULT_HOTKEYS, type HotkeyAction } from "@/config/hotkeys";
import { globalHotkeyRegistry } from "@/services/plugins/HotkeyRegistry";
import type { HotkeyValue } from "@/types/settings";

const keyCodes: Record<string, string> = { ",": "Comma", " ": "Space", space: "Space" };

function keyMatches(event: KeyboardEvent, key: string) {
  key = key.toLowerCase();
  if (event.key.toLowerCase() === key) return true;
  if (/^[a-z]$/.test(key)) return event.code.toLowerCase() === "key" + key;
  if (/^[0-9]$/.test(key)) return event.code === "Digit" + key;
  return event.code === keyCodes[key];
}

export function useGlobalHotkeys() {
  const settings = useSettingsStore();
  const lock = useAppLockStore();
  const modal = useModalStore();
  const app = useAppStore();

  const messages = useMessagesStore();
  function createNode(type: "chat" | "folder") {
    if (modal.activeId || !document.querySelector("[data-chat-navigation]")) return;
    app.setLeftSidebar(true);
    window.dispatchEvent(new CustomEvent(CREATE_NAVIGATION_NODE, { detail: type }));
  }
  const callbacks: Partial<Record<HotkeyAction, () => void>> = {
    toggle_settings: () => modal.toggle("settings"),
    close_modal: () => { modal.close(); messages.isEditorOpen = false; },
    toggle_search: () => modal.toggle("global-search"),
    toggle_search_quick: () => modal.toggle("global-search"),
    network_search: () => modal.open("global-search", { network: true }),
    chat_attachments: () => app.toggleRightSidebar(),
    create_chat: () => createNode("chat"),
    create_folder: () => createNode("folder"),
    new_message: () => document.querySelector<HTMLElement>("[data-chat-composer]")?.focus(),
    open_device_qr: () => modal.open("settings", { tab: "device", pairing: "show" }),
    scan_device_qr: () => modal.open("settings", { tab: "device", pairing: "scan" }),
  };

  for (const binding of DEFAULT_HOTKEYS) {
    const callback = callbacks[binding.action];
    if (callback) globalHotkeyRegistry.register({ ...binding, callback });
  }

  function handleKeydown(event: KeyboardEvent) {
    if (lock.locked || settings.values.global_hotkeys_enabled === false ||
        event.defaultPrevented || event.isComposing ||
        document.querySelector("dialog:modal, [data-hotkey-recording]")) return;

    for (const definition of globalHotkeyRegistry.getAll()) {
      if (definition.action === "close_modal" && !modal.activeId && !messages.isEditorOpen) continue;

      if (definition.action === "new_message" && (modal.activeId || !document.querySelector("[data-chat-composer]"))) continue;
      const saved = settings.values["hk_" + definition.action] ?? settings.values[definition.action];
      const binding = saved && typeof saved === "object" && "key" in saved ? saved as HotkeyValue : definition;
      if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) return;
      const ctrl = binding.meta ? event.ctrlKey : event.ctrlKey || event.metaKey;
      if (keyMatches(event, binding.key) && !!binding.ctrl === ctrl && (!binding.meta || event.metaKey) &&
          !!binding.alt === event.altKey && !!binding.shift === event.shiftKey) {
        if (definition.action === "chat_attachments" && (modal.activeId || !useNodeStore().activeChatId)) return;
        event.preventDefault();
        event.stopPropagation();
        definition.callback();
        return;
      }
    }
  }

  onMounted(() => window.addEventListener("keydown", handleKeydown, true));
  onUnmounted(() => window.removeEventListener("keydown", handleKeydown, true));
}
