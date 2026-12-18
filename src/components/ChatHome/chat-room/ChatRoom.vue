<!-- src/components/ChatHome/chat-room/ChatRoom.vue -->
<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useChatSettingsStore } from "@/stores/chatSettings";
import { useMessagesStore } from "@/stores/messages";
import { useNodeStore } from "@/stores/node";
import { useContentScrollLock } from "@/composables/useContentScrollLock";
import vSteppedScroll from "@/utils/steppedScroll";
import { useSettingsStore } from "@/stores/settings";
import vScrolling from "@/utils/scrolling";
import { pendingMessageJump } from "@/composables/useChatLinks";
import { useRoomSearch } from "./useRoomSearch";
import type { HistorySearchHit } from "@/api/protocol";
import RoomHeader from "./RoomHeader.vue";
import RoomHistory from "./RoomHistory.vue";

defineProps<{ typingNames: string[]; compact?: boolean }>();

const preferences = useSettingsStore();
const nodes = useNodeStore();
const messages = useMessagesStore();
const search = useRoomSearch(() => nodes.activeChatId);
const { term: searchTerm, hits: searchHits, selected: selectedHit, loading: searchLoading, error: searchError } = search;
const searching = computed(() => !!searchTerm.value);
let savedScroll = 0;

async function selectSearchHit(hit: HistorySearchHit) {
  await search.open(hit);
}
const scrollArea = ref<HTMLElement>();
const readyChat = ref<string>();
const loadingOlder = ref(false);
const scrollLocked = useContentScrollLock(
  () => (!nodes.activeChatId || readyChat.value === nodes.activeChatId) && !loadingOlder.value,
  () => nodes.activeChatId,
);
const latest = computed(() => {
  for (let index = messages.messages.length - 1; index >= 0; index--) {
    const message = messages.messages[index];
    if (message?.chatId === nodes.activeChatId) return message;
  }
});
function scrollToLatest(chatId: string) {
  const area = scrollArea.value;
  if (area && chatId === nodes.activeChatId && !searching.value) area.scrollTop = area.scrollHeight;
}
function onHistoryReady(chatId: string) {
  readyChat.value = chatId;
  scrollToLatest(chatId);
}
watch(() => nodes.activeChatId, () => { readyChat.value = undefined; }, { flush: "sync" });
async function followLatest(force = false) {
  const chatId = nodes.activeChatId;
  const area = scrollArea.value;
  if (!area || !chatId || readyChat.value !== chatId || searching.value) return;
  if (!force && area.scrollHeight - area.scrollTop - area.clientHeight > 96) return;
  await nextTick();
  scrollToLatest(chatId);
}
watch(() => latest.value?.id, () => followLatest(latest.value?.isOwn));

watch(searching, async active => {
  const area = scrollArea.value;
  if (!area) return;
  if (active) savedScroll = area.scrollTop;
  const chatId = nodes.activeChatId;
  const jumping = !!pendingMessageJump.value;
  await nextTick();
  if (active !== searching.value || chatId !== nodes.activeChatId) return;
  if (active) area.scrollTop = 0;
  else if (!jumping && !pendingMessageJump.value && readyChat.value === chatId) area.scrollTop = savedScroll;
}, { flush: "sync" });

watch([pendingMessageJump, readyChat, searching], ([target, ready, inSearch]) => {
  if (inSearch) return;
  if (!target?.messageId || target.chatId !== ready) return;
  const message = document.getElementById("msg-" + target.messageId);
  if (!message || !scrollArea.value?.contains(message)) return;
  pendingMessageJump.value = undefined;
  message.scrollIntoView({ block: "center" });
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    message.animate([{ outline: "2px solid var(--color-accent)" }, { outline: "2px solid transparent" }], 1200);
  }
}, { flush: "post", immediate: true });

const chatSettingsStore = useChatSettingsStore();

// Стандартная ширина (offset = 0)
const headerWidthClass = computed(() => chatSettingsStore.getMaxWidthClass(0));
</script>

<template>
  <div class="relative h-full w-full overflow-hidden bg-transparent">
    <!-- Шапка -->
    <div
      v-if="!compact" class="absolute top-4 left-0 right-0 z-20 pointer-events-none flex justify-center px-4"
    >
      <div
        class="w-full pointer-events-auto transition-all duration-200"
        :class="headerWidthClass"
      >
        <RoomHeader :search="search" />
      </div>
    </div>

    <!-- Лента сообщений -->
    <div
      ref="scrollArea"
      v-scrolling
      v-stepped-scroll="preferences.values.stepped_scroll === true && !scrollLocked && !searching"
      class="h-full w-full custom-scrollbar [scrollbar-gutter:stable]"
      :class="[scrollLocked ? 'overflow-hidden' : 'overflow-y-auto', compact ? 'px-2 pt-3 pb-16' : ['px-4 pb-36', searching ? 'pt-28' : 'pt-24']]"
      :aria-busy="scrollLocked"
    >
      <div
        class="w-full mx-auto transition-all duration-200"
        :class="headerWidthClass"
      >
        <RoomHistory
          @search-mark="search.query.value = $event"
          :typing-names="typingNames"
          :searching="searching"
          :search-hits="searchHits"
          :search-loading="searchLoading"
          :search-error="searchError"
          :selected-hit="selectedHit"
          @select-search-hit="selectSearchHit"
          @ready="onHistoryReady"
          @loading-older="loadingOlder = $event"
          @incoming-activity="followLatest()"
        />
      </div>
    </div>
  </div>
</template>
