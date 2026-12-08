// src/services/plugins/HotkeyRegistry.ts
import { shallowReactive } from "vue";
import type { HotkeyDefinition } from "./api/hotkeys";

class HotkeyRegistry {
  private hotkeys = shallowReactive(new Map<string, HotkeyDefinition>());

  register(def: HotkeyDefinition) {
    this.hotkeys.set(def.action, def);
  }

  unregister(action: string) {
    this.hotkeys.delete(action);
  }

  get(action: string): HotkeyDefinition | undefined {
    return this.hotkeys.get(action);
  }

  getAll(): HotkeyDefinition[] {
    return Array.from(this.hotkeys.values());
  }
}

export const globalHotkeyRegistry = new HotkeyRegistry();
