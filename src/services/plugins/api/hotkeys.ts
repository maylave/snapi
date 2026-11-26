// src/services/plugins/api/hotkeys.ts
import { globalHotkeyRegistry } from "@/services/plugins/HotkeyRegistry";

export interface HotkeyDefinition {
  action: string;
  label: string;
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  meta?: boolean;
  callback: () => void;
}

export const hotkeysAPI = {
  register: (definition: HotkeyDefinition) => {
    globalHotkeyRegistry.register(definition);
    console.log(
      `[Hotkeys API] Зарегистрирован хорткат для действия: ${definition.action}`,
    );
  },

  unregister: (actionName: string) => {
    globalHotkeyRegistry.unregister(actionName);
    console.log(`[Hotkeys API] Удален хорткат: ${actionName}`);
  },
};
