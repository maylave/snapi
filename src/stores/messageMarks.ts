import { defineStore } from "pinia";
import { ref } from "vue";
import type { Message } from "@/types/message";
import type { HistorySearchHit } from "@/api/protocol";
import { profileStorageKey } from "@/utils/profileSession";

export const markColors = {
  blue: { label: "Синий", value: "#60a5fa" },
  green: { label: "Зелёный", value: "#34d399" },
  amber: { label: "Жёлтый", value: "#fbbf24" },
  violet: { label: "Фиолетовый", value: "#a78bfa" },
};
export type MarkColor = keyof typeof markColors;
interface Mark {
  favorite: boolean;
  tags: string[];
  inlineTags?: string[];
  color?: MarkColor | undefined;
  chatId: string;
  preview: string;
  at: number;
}

export const useMessageMarks = defineStore("message-marks", () => {
  const key = profileStorageKey("snapi.messageMarks");
  const entries = ref<Record<string, Mark>>({});
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) entries.value = saved;
  } catch { /* Start with an empty index if storage is unavailable. */ }

  function update(messages: Message[], patch: Partial<Pick<Mark, "favorite" | "tags" | "inlineTags" | "color">>) {
    const next = { ...entries.value };
    for (const message of messages) {
      const first = message.content.map(block => block as Record<string, unknown>).find(block => block.text || block.name || block.code || block.title);
      const mark: Mark = {
        ...(next[message.id] ?? { favorite: false, tags: [] }), ...patch,
        chatId: message.chatId, at: message.timestamp.getTime(),
        preview: String(first?.text || first?.name || first?.code || first?.title || "Вложение").slice(0, 140),
      };
      if (mark.favorite || mark.tags.length || mark.inlineTags?.length || mark.color) next[message.id] = mark;
      else delete next[message.id];
    }
    localStorage.setItem(key, JSON.stringify(next));
    entries.value = next;
  }

  function search(chatId: string, query: string): HistorySearchHit[] {
    const tag = query.slice(1).toLocaleLowerCase();
    return Object.entries(entries.value)
      .filter(([, m]) => (!chatId || m.chatId === chatId) && (query === "★" ? m.favorite : [...m.tags, ...(m.inlineTags ?? [])].some(t => t.startsWith(tag))))
      .map(([id, m]) => ({ id, chatId: m.chatId, chatName: "", kind: "text" as const, preview: [m.preview, ...[...new Set([...m.tags, ...(m.inlineTags ?? [])])].map(t => "#" + t)].join(" "), at: m.at }))
      .sort((a, b) => b.at - a.at);
  }

  function remove(id: string) {
    if (!entries.value[id]) return;
    const next = { ...entries.value };
    delete next[id];
    entries.value = next;
    localStorage.setItem(key, JSON.stringify(next));
  }

  function indexText(message: Message) {
    if (message.transient) return;
    const tags = new Set<string>();
    for (const block of message.content) {
      if (block.type !== "text" || typeof block.text !== "string") continue;
      for (const match of block.text.normalize("NFC").matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu)) {
        tags.add(match[1]!.toLocaleLowerCase());
      }
    }
    const inlineTags = [...tags];
    const previous = entries.value[message.id]?.inlineTags ?? [];
    if (inlineTags.length === previous.length && inlineTags.every((tag, i) => tag === previous[i])) return;
    try { update([message], { inlineTags }); } catch (error) { console.warn("Не удалось сохранить индекс тегов", error); }
  }

  return { entries, update, search, remove, indexText };
});
