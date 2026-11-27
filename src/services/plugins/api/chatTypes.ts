import { computed, shallowReactive, type Component } from "vue";

export interface ChatTypeDefinition {
  id: string;
  label: string;
  component?: Component;
}

const blocks = shallowReactive(new Map<string, Required<ChatTypeDefinition>>());
export const workspaceBlockOptions = computed(() => [...blocks.values()]);
export const workspaceBlocksAPI = {
  register({ id, label, component }: Required<ChatTypeDefinition>) {
    if (!id?.trim() || !label?.trim() || !component || blocks.has(id)) {
      throw new Error("Invalid or duplicate workspace block");
    }
    blocks.set(id, { id, label, component });
  },
  unregister(id: string) { blocks.delete(id); },
};
export function getWorkspaceBlock(id: string) { return blocks.get(id); }

const builtInTypes: ChatTypeDefinition[] = [
  { id: "standard", label: "Обычный чат" },
  { id: "table", label: "Таблица" },
  { id: "constructor", label: "Конструктор" },
];

const pluginTypes = shallowReactive(new Map<string, ChatTypeDefinition>());

export const chatTypeOptions = computed(() =>
  [...builtInTypes, ...pluginTypes.values()].map(({ id, label }) => ({
    value: id,
    label,
  })),
);

export function getPluginChatView(id: string): Component | undefined {
  return pluginTypes.get(id)?.component;
}

export const chatTypesAPI = {
  register({ id, label, component }: ChatTypeDefinition) {
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(id) || !label.trim()) {
      throw new Error("Chat type requires a valid ID and a non-empty label.");
    }
    if (id === "design" || builtInTypes.some((type) => type.id === id) || pluginTypes.has(id)) {
      throw new Error(`Chat type already registered: ${id}`);
    }
    pluginTypes.set(id, { id, label: label.trim(), component });
  },

  unregister(id: string) {
    pluginTypes.delete(id);
  },
};
