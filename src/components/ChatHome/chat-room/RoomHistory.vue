<!-- src/components/ChatHome/chat-room/RoomHistory.vue -->
<script setup lang="ts">
import { computed, nextTick, reactive, watch, ref } from "vue";
import { storeToRefs } from "pinia";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton.vue";
import { useSettingsStore } from "@/stores/settings";
import RoomMessage from "../message/RoomMessage.vue";
import { useMessagesStore } from "@/stores/messages";
import { useNodeStore } from "@/stores/node";
import { useContextMenuStore } from "@/stores/contexMenu";
import { useModalStore } from "@/stores/appModal";
import type { HistorySearchHit } from "@/api/protocol";
import type { Message } from "@/types/message";
import { getMessageMenuItems } from "@/config/contextMenu/messageContext";

const props = defineProps<{
  typingNames: string[];
  searching: boolean;
  searchHits: HistorySearchHit[];
  searchLoading: boolean;
  searchError: string;
  selectedHit: number;
}>();
const appearance = useSettingsStore();
const messagesStore = useMessagesStore();
const nodeStore = useNodeStore();
const contextMenu = useContextMenuStore();

const { messages } = storeToRefs(messagesStore);
const emit = defineEmits<{ ready: [chatId: string]; loadingOlder: [loading: boolean]; incomingActivity: []; selectSearchHit: [hit: HistorySearchHit] }>();
const isLoading = ref(true);
const loadingOlderChats = reactive(new Set<string>());
const loadingOlder = computed(() => loadingOlderChats.has(nodeStore.activeChatId));
watch(loadingOlder, loading => emit("loadingOlder", loading), { flush: "sync" });
const incoming = computed(() =>
  [...messagesStore.incoming.entries()].filter(([, item]) => item.chatId === nodeStore.activeChatId),
);
const activityCount = computed(() => incoming.value.length + Number(props.typingNames.length > 0));
const incomingAlignment = computed(() => appearance.getSide(false) === "right" ? "self-end" : "self-start");
watch(activityCount, (count, previous) => {
  if (count > previous) emit("incomingActivity");
});

const olderError = ref(false);

async function loadOlder() {
  const chatId = nodeStore.activeChatId;
  if (!chatId || loadingOlder.value) return;
  loadingOlderChats.add(chatId);
  olderError.value = false;
  try {
    await messagesStore.loadOlder(chatId);
  } catch {
    if (nodeStore.activeChatId === chatId) olderError.value = true;
  } finally {
    loadingOlderChats.delete(chatId);
  }
}

function handleContextMenu(event: MouseEvent, message: Message) {
  const handlers = {
    onForward: (msg: Message) => useModalStore().open("forward-message", msg),
    onReply: (msg: Message) => {
      messagesStore.startReplyMessage(msg);
    },
    onEdit: (msg: Message) => {
      messagesStore.startEditMessage(msg);
    },
    onDelete: (msg: Message) => {
      messagesStore.deleteMessage(msg.id);
    },
    onCopyText: (msg: Message) => {
      const text = msg.content
        .map((b) => (b as any).text || (b as any).code || "")
        .filter(Boolean)
        .join("\n");
      navigator.clipboard.writeText(text);
    },
  };
  const items = getMessageMenuItems(message, handlers, "full");
  contextMenu.open(event, items, "full");
}

watch(
  () => nodeStore.activeChatId,
  async (newChatId, _, onCleanup) => {
    let current = true;
    onCleanup(() => { current = false; });
    olderError.value = false;
    isLoading.value = !!newChatId;
    if (newChatId) {
      try {
        await messagesStore.loadMessages(newChatId);
      } finally {
        if (current) {
          isLoading.value = false;
          await nextTick();
          if (current) emit("ready", newChatId);
        }
      }
    }
  },
  { immediate: true },
);

const currentMessages = computed(() => {
  return messages.value.filter(
    (message) => message.chatId === nodeStore.activeChatId,
  );
});

const MONTH_NAMES = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

/**
 * Преобразует дату сообщения в красивый текст разделителя:
 * "Сегодня", "Вчера", "24 октября" или "15 декабря 2025"
 */
function formatDateDivider(rawDate: Date | string | number): string {
  const date = new Date(rawDate);
  if (isNaN(date.getTime())) return "Сегодня";

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const targetDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (targetDay.getTime() === today.getTime()) {
    return "Сегодня";
  }
  if (targetDay.getTime() === yesterday.getTime()) {
    return "Вчера";
  }

  const day = date.getDate();
  const month = MONTH_NAMES[date.getMonth()];

  if (date.getFullYear() === now.getFullYear()) {
    return `${day} ${month}`;
  }
  return `${day} ${month} ${date.getFullYear()}`;
}

interface MessageDateGroup {
  dateKey: string;
  dateLabel: string;
  messages: Message[];
}

/**
 * Группирует сообщения по календарным суткам с разделителями
 */
const groupedByDay = computed<MessageDateGroup[]>(() => {
  const groups: MessageDateGroup[] = [];
  let lastKey = "";
  let currentGroup: MessageDateGroup | null = null;

  for (const msg of currentMessages.value) {
    const d = new Date(msg.timestamp);
    const validDate = isNaN(d.getTime()) ? new Date() : d;
    const dateKey = `${validDate.getFullYear()}-${validDate.getMonth()}-${validDate.getDate()}`;

    if (dateKey !== lastKey) {
      lastKey = dateKey;
      currentGroup = {
        dateKey,
        dateLabel: formatDateDivider(validDate),
        messages: [],
      };
      groups.push(currentGroup);
    }

    currentGroup?.messages.push(msg);
  }

  return groups;
});
</script>

<template>
  <!-- При клике в пустоту закрываем меню (если открыто) -->
  <div
    class="flex flex-col min-h-full gap-3 relative" :class="searching ? 'justify-start' : 'justify-end'"
    @click="contextMenu.close"
  >
    <!-- Скелетная анимация загрузки -->
    <section v-if="searching" class="grid content-start gap-2 self-stretch" aria-label="Поиск по истории чата">
      <p v-if="searchError || searchLoading || !searchHits.length" role="status" class="px-3 py-2 text-sm text-on-surface-variant">
        {{ searchError || (searchLoading ? "Ищем в истории чата…" : "Совпадений в этом чате нет") }}
      </p>
      <div id="room-search-results" role="listbox" aria-label="Результаты поиска по чату" class="grid gap-1">
        <button v-for="(hit, index) in searchHits" :id="'room-search-hit-' + index" :key="hit.id" type="button"
          role="option" :aria-selected="selectedHit === index"
          class="flex w-full items-start justify-between gap-3 rounded-(--menu-item-radius) border border-(--menu-border) bg-(--menu-bg) px-3 py-2 text-left text-sm text-on-surface hover:border-accent"
          :class="{ 'border-accent': selectedHit === index }"
          @click.stop="emit('selectSearchHit', hit)">
          <span class="min-w-0 wrap-anywhere">{{ hit.preview }}</span>
          <time v-if="hit.at" class="shrink-0 text-xs text-on-surface-variant">{{ formatDateDivider(hit.at) }}</time>
        </button>
      </div>
    </section>
    <div v-show="!searching" class="contents">
      <template v-if="isLoading">
        <div role="status" aria-label="Загружаем историю" class="flex flex-col gap-4 w-full motion-safe:animate-pulse mb-2">
          <div
            class="self-start w-2/3 max-w-sm rounded-2xl rounded-bl-sm bg-white/10 h-16"
          ></div>
          <div
            class="self-end w-1/2 max-w-sm rounded-2xl rounded-br-sm bg-sky-500/20 h-12 mt-4"
          ></div>
        </div>
      </template>
      <!-- Сообщения с умными разделителями по датам -->
      <template v-else>
        <button v-if="nodeStore.activeChatId && messagesStore.hasMore[nodeStore.activeChatId]"
          type="button" class="self-center rounded-lg border border-(--menu-border) bg-(--menu-bg) px-3 py-1 text-xs text-on-surface"
          :disabled="loadingOlder" @click="loadOlder">
          {{ loadingOlder ? "Загрузка…" : olderError ? "Повторить загрузку" : "Загрузить предыдущие сообщения" }}
        </button>
        <div
          v-for="group in groupedByDay"
          :key="group.dateKey"
          class="flex flex-col gap-3"
        >
          <!-- Стеклянный разделитель даты («Сегодня», «Вчера», «24 октября») -->
          <div class="sticky top-2 z-10 flex justify-center my-1.5 pointer-events-none">
            <div
              class="message-date px-3.5 py-1 rounded-full text-[11px] font-medium tracking-wide text-white/75 bg-[#0d1522]/80 backdrop-blur-xl border border-white/10 shadow-[0_4px_12px_rgba(0,0,0,0.3)] select-none pointer-events-auto"
            >
              {{ group.dateLabel }}
            </div>
          </div>
          <!-- Сообщения за этот день -->
          <RoomMessage
            v-for="message in group.messages"
            :key="message.id"
            :message="message"
            @contextmenu="handleContextMenu"
          />
        </div>
        <!-- Пустое состояние, если в диалоге пока нет сообщений -->
        <div
          v-if="currentMessages.length === 0 && !activityCount"
          class="flex flex-col items-center justify-center my-auto py-16 text-center text-white/35 text-xs select-none"
        >
          Начните общение — отправьте первое сообщение
        </div>
        <div
          v-for="[key, item] in incoming"
          :key="key"
          class="w-52 max-w-(--msg-max-width) rounded-(--msg-radius-base) bg-(--msg-bg-other) px-3 py-2 text-(--msg-text-other)"
          :class="incomingAlignment"
        >
          <LoadingSkeleton
            :variant="item.fileName === undefined ? 'message' : 'file'"
            :label="item.fileName === undefined ? 'Получаем сообщение…' : 'Получаем файл: ' + item.fileName"
          />
          <p aria-hidden="true" class="mt-1 truncate text-xs opacity-80">
            {{ item.fileName === undefined ? "Получаем сообщение…" : "Получаем файл: " + item.fileName }}
          </p>
        </div>
        <div
          v-if="typingNames.length"
          role="status"
          class="flex items-center gap-2 rounded-(--msg-radius-base) bg-(--msg-bg-other) px-3 py-2 text-xs text-(--msg-text-other)"
          :class="incomingAlignment"
        >
          <span aria-hidden="true" class="flex gap-0.5 motion-safe:animate-pulse">
            <span v-for="dot in 3" :key="dot" class="size-1 rounded-full bg-current"></span>
          </span>
          <span class="min-w-0 wrap-anywhere">
            {{ typingNames.join(", ") }} {{ typingNames.length === 1 ? "печатает…" : "печатают…" }}
          </span>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
[data-scrolling] .message-date {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
</style>
