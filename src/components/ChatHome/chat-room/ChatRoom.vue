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
import RoomHeader from "./RoomHeader.vue";
import RoomHistory from "./RoomHistory.vue";

defineProps<{ typingCount: number }>();

const preferences = useSettingsStore();
const nodes = useNodeStore();
const messages = useMessagesStore();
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
  if (area && chatId === nodes.activeChatId) area.scrollTop = area.scrollHeight;
}
function onHistoryReady(chatId: string) {
  readyChat.value = chatId;
  scrollToLatest(chatId);
}
watch(() => nodes.activeChatId, () => { readyChat.value = undefined; }, { flush: "sync" });
async function followLatest(force = false) {
  const chatId = nodes.activeChatId;
  const area = scrollArea.value;
  if (!area || !chatId || readyChat.value !== chatId) return;
  if (!force && area.scrollHeight - area.scrollTop - area.clientHeight > 96) return;
  await nextTick();
  scrollToLatest(chatId);
}
watch(() => latest.value?.id, () => followLatest(latest.value?.isOwn));

const chatSettingsStore = useChatSettingsStore();

// Стандартная ширина (offset = 0)
const headerWidthClass = computed(() => chatSettingsStore.getMaxWidthClass(0));
</script>

<template>
  <div class="relative h-full w-full overflow-hidden bg-transparent">
    <!-- Шапка -->
    <div
      class="absolute top-4 left-0 right-0 z-20 pointer-events-none flex justify-center px-4"
    >
      <div
        class="w-full pointer-events-auto transition-all duration-200"
        :class="headerWidthClass"
      >
        <RoomHeader />
      </div>
    </div>

    <!-- Лента сообщений -->
    <div
      ref="scrollArea"
      v-scrolling
      v-stepped-scroll="preferences.values.stepped_scroll === true && !scrollLocked"
      class="h-full w-full custom-scrollbar px-4 pt-24 pb-36 [scrollbar-gutter:stable]"
      :class="scrollLocked ? 'overflow-hidden' : 'overflow-y-auto'"
      :aria-busy="scrollLocked"
    >
      <div
        class="w-full mx-auto transition-all duration-200"
        :class="headerWidthClass"
      >
        <RoomHistory
          :typing-count="typingCount"
          @ready="onHistoryReady"
          @loading-older="loadingOlder = $event"
          @incoming-activity="followLatest()"
        />
      </div>
    </div>
  </div>
</template>
