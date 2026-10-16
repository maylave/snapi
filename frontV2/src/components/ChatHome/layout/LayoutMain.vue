<!-- src/components/ChatHome/layout/LayoutMain.vue -->
<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import {
  Network,
  MessageSquare,
  LayoutGrid,
  ChevronDown,
} from "lucide-vue-next";
import ChatRoom from "../chat-room/ChatRoom.vue";
import ChatInput from "../chat-input/ChatInput.vue";
import NodeGraphView from "../graph/NodeGraphView.vue";
import InfiniteCanvasView from "../canvas/InfiniteCanvasView.vue";
import { useMessagesStore } from "@/stores/messages";
import { useNodeStore } from "@/stores/node";
import { useChatSettingsStore } from "@/stores/chatSettings";
import type { ChatAttachment } from "@/config/chatInput";

export type ViewMode = "chat" | "graph" | "canvas";

const text = ref("");
const viewMode = ref<ViewMode>("chat");
const isDropdownOpen = ref(false);

const viewOptions: Array<{
  id: ViewMode;
  label: string;
  hint: string;
  icon: any;
}> = [
  {
    id: "chat",
    label: "Режим чата",
    hint: "Сообщения и блоки",
    icon: MessageSquare,
  },
  {
    id: "graph",
    label: "Граф связей",
    hint: "В стиле Obsidian",
    icon: Network,
  },
  {
    id: "canvas",
    label: "Бесконечный холст",
    hint: "Доска с карточками",
    icon: LayoutGrid,
  },
];

const currentOption = computed(
  () => viewOptions.find((o) => o.id === viewMode.value) ?? viewOptions[0]!,
);

const selectMode = (mode: ViewMode) => {
  viewMode.value = mode;
  isDropdownOpen.value = false;
};

// Переключение режимов по кругу через Shift + Tab
const cycleViewMode = () => {
  const currentIndex = viewOptions.findIndex((o) => o.id === viewMode.value);
  const nextIndex = (currentIndex + 1) % viewOptions.length;
  const nextOption = viewOptions[nextIndex];
  if (nextOption) {
    viewMode.value = nextOption.id;
  }
  isDropdownOpen.value = false;
};

const handleGlobalKeydown = (e: KeyboardEvent) => {
  if (e.shiftKey && e.key === "Tab") {
    e.preventDefault();
    cycleViewMode();
  } else if (e.key === "Escape") {
    isDropdownOpen.value = false;
  }
};

onMounted(() => {
  window.addEventListener("keydown", handleGlobalKeydown);
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleGlobalKeydown);
});

const messagesStore = useMessagesStore();
const nodeStore = useNodeStore();
const chatSettingsStore = useChatSettingsStore();

const inputWidthClass = computed(() => chatSettingsStore.getMaxWidthClass(0));

const handleSend = (payload?: {
  text: string;
  attachments?: ChatAttachment[];
}) => {
  const contentText = payload?.text ?? text.value;
  const attachments = payload?.attachments ?? [];

  if (!contentText.trim() && attachments.length === 0) return;

  const activeId = nodeStore.activeChatId || "hello";

  messagesStore.sendFromChatInput(
    {
      text: contentText,
      attachments,
    },
    activeId,
  );

  text.value = "";
};

const openChatFromVisualView = (chatId: string) => {
  nodeStore.selectChat(chatId);
  viewMode.value = "chat";
};
</script>

<template>
  <main class="relative h-screen w-full overflow-hidden bg-background">
    <!-- Выпадающий список выбора режима + подсказка Shift+Tab -->
    <div class="absolute top-4 right-4 z-30">
      <button
        type="button"
        class="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#1e1e26]/90 hover:bg-[#262630] border border-white/10 text-xs font-medium text-white backdrop-blur-xl shadow-lg transition-all"
        @click="isDropdownOpen = !isDropdownOpen"
      >
        <component :is="currentOption.icon" class="w-4 h-4 text-sky-400" />
        <span>{{ currentOption.label }}</span>
        <span
          class="px-1.5 py-0.5 rounded bg-white/10 text-[10px] text-white/50 font-mono"
        >
          Shift+Tab
        </span>
        <ChevronDown
          :class="{ 'rotate-180': isDropdownOpen }"
          class="w-3.5 h-3.5 text-white/50 transition-transform duration-200"
        />
      </button>

      <!-- Выпадающее меню -->
      <Transition name="dropdown-fade">
        <div
          v-if="isDropdownOpen"
          class="absolute right-0 mt-2 w-60 p-1.5 rounded-2xl bg-[#1b1b22]/95 backdrop-blur-2xl border border-white/10 shadow-2xl space-y-1"
        >
          <button
            v-for="opt in viewOptions"
            :key="opt.id"
            type="button"
            class="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors"
            :class="
              viewMode === opt.id
                ? 'bg-sky-500/20 text-white border border-sky-400/30'
                : 'text-white/70 hover:bg-white/5 hover:text-white border border-transparent'
            "
            @click="selectMode(opt.id)"
          >
            <component
              :is="opt.icon"
              class="w-4 h-4 shrink-0"
              :class="viewMode === opt.id ? 'text-sky-400' : 'text-white/40'"
            />
            <div class="min-w-0 flex-1">
              <div class="text-xs font-medium truncate">{{ opt.label }}</div>
              <div class="text-[10px] text-white/40 truncate">
                {{ opt.hint }}
              </div>
            </div>
          </button>
        </div>
      </Transition>
    </div>

    <!-- Режим 1: Стандартный чат -->
    <template v-if="viewMode === 'chat'">
      <div class="h-full w-full">
        <ChatRoom />
      </div>

      <div
        class="absolute bottom-6 left-0 right-0 z-20 pointer-events-none flex justify-center px-4"
      >
        <div
          class="w-full pointer-events-auto transition-all duration-200"
          :class="inputWidthClass"
        >
          <ChatInput @send="handleSend" v-model="text" />
        </div>
      </div>
    </template>

    <!-- Режим 2: Граф связей (Obsidian) -->
    <NodeGraphView
      @open-chat="openChatFromVisualView"
      v-else-if="viewMode === 'graph'"
    />

    <!-- Режим 3: Бесконечный холст (Доска сыщика с блоками и чатами) -->
    <InfiniteCanvasView
      @open-chat="openChatFromVisualView"
      v-else-if="viewMode === 'canvas'"
    />
  </main>
</template>

<style scoped>
.dropdown-fade-enter-active,
.dropdown-fade-leave-active {
  transition: all 0.16s ease;
}
.dropdown-fade-enter-from,
.dropdown-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.97);
}
</style>
