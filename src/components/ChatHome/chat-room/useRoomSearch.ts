import { computed, ref, shallowRef, watch } from "vue";
import { api } from "@/api/client";
import type { HistorySearchHit } from "@/api/protocol";
import { openChatLink } from "@/composables/useChatLinks";
import { useMessagesStore } from "@/stores/messages";

import { useMessageMarks } from "@/stores/messageMarks";

export function useRoomSearch(chatId: () => string) {
  const marks = useMessageMarks();
  const messages = useMessagesStore();
  const query = ref("");
  const loading = ref(false);
  const remoteHits = shallowRef<HistorySearchHit[]>([]);
  const selected = ref(0);
  const error = ref("");
  const term = computed(() => query.value.trim());
  const currentMessages = computed(() => messages.messages.filter(message => message.chatId === chatId()));
  let activation = 0;

  const hits = computed(() => {
    const needle = term.value.toLocaleLowerCase();
    if (!needle) return [];
    if (needle.startsWith("#") || needle === "★") return marks.search(chatId(), needle);
    const result = new Map(remoteHits.value.map(hit => [hit.id, hit]));
    for (let index = currentMessages.value.length - 1; index >= 0 && result.size < 20; index--) {
      const message = currentMessages.value[index];
      if (!message || message.transient || result.has(message.id)) continue;
      const found = message.content.flatMap(block => {
        const fields = block as Record<string, unknown>;
        return [fields.text, fields.code, fields.fileName, fields.name, fields.title, fields.alt, fields.question];
      }).find((field): field is string => typeof field === "string" && field.toLocaleLowerCase().includes(needle));
      if (!found) continue;
      const start = Math.max(0, found.toLocaleLowerCase().indexOf(needle) - 25);
      result.set(message.id, {
        id: message.id, chatId: message.chatId, chatName: "", kind: "text",
        preview: found.slice(start, start + 140), at: message.timestamp.getTime(),
      });
    }
    return [...result.values()].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  });

  watch(chatId, () => { query.value = ""; activation++; }, { flush: "sync" });
  watch([term, chatId, api.status], ([value, id, status], _, onCleanup) => {
    activation++;
    remoteHits.value = [];
    selected.value = 0;
    error.value = "";
    loading.value = !!(id && value && !value.startsWith("#") && value !== "★" && status === "open");
    if (!loading.value) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const result = await api.request("history:search", {
          term: value.slice(0, 200), kind: "message", scope: "local", chatId: id,
        });
        if (active) remoteHits.value = result.filter(hit => hit.chatId === id && hit.kind !== "chat");
      } catch {
        if (active) error.value = "Не удалось проверить остальную историю чата.";
      } finally {
        if (active) loading.value = false;
      }
    }, 180);
    onCleanup(() => { active = false; clearTimeout(timer); });
  }, { flush: "sync" });

  function move(direction: number) {
    if (!hits.value.length) return;
    selected.value = (selected.value + direction + hits.value.length) % hits.value.length;
  }

  async function open(hit = hits.value[selected.value]) {
    if (!hit || hit.chatId !== chatId()) return false;
    const request = ++activation;
    error.value = "";
    try {
      await openChatLink({ chatId: hit.chatId, messageId: hit.id });
      if (request !== activation) return false;
      query.value = "";
      return true;
    } catch (reason) {
      if (request === activation) error.value = reason instanceof Error ? reason.message : "Не удалось открыть сообщение.";
      return false;
    }
  }

  return { query, term, hits, loading, selected, error, move, open };
}
