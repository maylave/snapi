import { computed, ref, watch, type Ref } from "vue";
import { useNodeStore } from "@/stores/node";
import { useMessagesStore } from "@/stores/messages";
import { useSettingsStore } from "@/stores/settings";
import { chatNavigationMode } from "@/config/Settings/appearance/Sidebar";
import { profileStorageKey } from "@/utils/profileSession";
import type { AppNode } from "@/types/chat";

export const sortOptions = [
  { id: "default", label: "Текущий порядок" },
  { id: "activity", label: "По активности" },
  { id: "name", label: "По имени" },
] as const;
type SortOrder = typeof sortOptions[number]["id"];

function savedPreference<T>(name: string, fallback: T, restore: (value: unknown) => T): Ref<T> {
  const key = profileStorageKey("snapi.navigation." + name);
  let initial = fallback;
  try { initial = restore(JSON.parse(localStorage.getItem(key) ?? "null")); } catch {}
  const preference = ref(initial) as Ref<T>;
  watch(preference, value => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  });
  return preference;
}

const chatIds = (value: unknown): string[] => Array.isArray(value)
  ? [...new Set(value.filter((id): id is string => typeof id === "string"))] : [];

export function useChatNavigation() {
  const nodes = useNodeStore();
  const messages = useMessagesStore();
  const settings = useSettingsStore();
  const mode = computed(() => settings.get(chatNavigationMode));
  const folderCounts = computed(() => {
    const counts = new Map<string, { chat: number; folder: number }>();
    for (const node of nodes.nodes) {
      if (!node.parentId) continue;
      const count = counts.get(node.parentId) ?? { chat: 0, folder: 0 };
      count[node.type]++;
      counts.set(node.parentId, count);
    }
    return counts;
  });

  function opensSeparately(id: string) {
    if (mode.value === "explorer") return true;
    if (mode.value !== "hybrid") return false;
    const count = folderCounts.value.get(id);
    return !!count && (count.chat >= 10 || count.folder >= 2);
  }
  const folderId = ref<string>();
  const pinned = savedPreference("pinned", [], chatIds);
  const recent = savedPreference("recent", [], chatIds);
  const order = savedPreference<SortOrder>("order", "default", value =>
    value === "activity" || value === "name" ? value : "default");
  const byId = computed(() => new Map(nodes.nodes.map(node => [node.id, node])));
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

  watch(() => nodes.activeChatId, id => {
    if (id) recent.value = [id, ...recent.value.filter(previous => previous !== id)].slice(0, 20);
  }, { immediate: true });

  function ancestors(id?: string) {
    const path: AppNode[] = [];
    const visited = new Set<string>();
    while (id && !visited.has(id)) {
      visited.add(id);
      const folder = byId.value.get(id);
      if (folder?.type !== "folder") break;
      path.unshift(folder);
      id = folder.parentId;
    }
    return path;
  }

  const folderPath = computed(() => mode.value === "tree" ? [] : ancestors(folderId.value));
  const currentFolder = computed(() => folderPath.value[folderPath.value.length - 1]);
  watch([mode, folderId, currentFolder], ([navigationMode, id, folder]) => {
    if (id && (navigationMode === "tree" || !folder)) folderId.value = undefined;
  });

  function chats(ids: string[]) {
    return ids.map(id => byId.value.get(id)).filter((node): node is AppNode => node?.type === "chat");
  }

  function togglePin(id: string) {
    pinned.value = pinned.value.includes(id) ? pinned.value.filter(value => value !== id) : [...pinned.value, id];
  }

  const activity = computed(() => {
    const latest = new Map<string, number>();
    for (const message of messages.messages) {
      const time = message.timestamp.getTime() || 0;
      latest.set(message.chatId, Math.max(time, latest.get(message.chatId) ?? 0));
    }
    for (const [chat, time] of [...latest]) {
      for (const folder of ancestors(byId.value.get(chat)?.parentId)) {
        latest.set(folder.id, Math.max(latest.get(folder.id) ?? 0, time));
      }
    }
    return latest;
  });

  function sort(items: AppNode[]) {
    if (order.value === "default") return items;
    return [...items].sort((a, b) => {
      if (order.value === "activity") {
        const difference = (activity.value.get(b.id) ?? 0) - (activity.value.get(a.id) ?? 0);
        if (difference) return difference;
      }
      return collator.compare(a.label, b.label);
    });
  }

  return { opensSeparately, folderId, currentFolder, folderPath, ancestors, order, sort,
    pinned, togglePin, pinnedChats: computed(() => chats(pinned.value)),
    recentChats: computed(() => chats(recent.value).slice(0, 5)) };
}
