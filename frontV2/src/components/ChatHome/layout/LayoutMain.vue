<!-- src/components/ChatHome/layout/LayoutMain.vue -->
<script setup lang="ts">
import { ref, computed } from "vue";
import { Network, MessageSquare } from "lucide-vue-next";
import ChatRoom from "../chat-room/ChatRoom.vue";
import ChatInput from "../chat-input/ChatInput.vue";
import NodeGraphView from "../graph/NodeGraphView.vue";
import { useMessagesStore } from "@/stores/messages";
import { useNodeStore } from "@/stores/node";
import { useChatSettingsStore } from "@/stores/chatSettings";
import type { ChatAttachment } from "@/config/chatInput";

const text = ref("");
const viewMode = ref<"chat" | "graph">("chat");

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
</script>

<template>
  <main class="relative h-screen w-full overflow-hidden bg-background">
    <!-- Кнопка переключения Чат / Граф (в стиле Obsidian) -->
    <button
      type="button"
      class="absolute top-4 right-4 z-30 flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-white/80 hover:text-white backdrop-blur-md transition-all"
      @click="viewMode = viewMode === 'chat' ? 'graph' : 'chat'"
    >
      <Network v-if="viewMode === 'chat'" class="w-4 h-4 text-sky-400" />
      <MessageSquare v-else class="w-4 h-4 text-sky-400" />
      <span>{{ viewMode === "chat" ? "Граф связей" : "Вернуться в чат" }}</span>
    </button>

    <!-- Режим 1: Граф связей как в Obsidian -->
    <NodeGraphView v-if="viewMode === 'graph'" @open-chat="viewMode = 'chat'" />

    <!-- Режим 2: Стандартная лента чата -->
    <template v-else>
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
          <ChatInput v-model="text" @send="handleSend" />
        </div>
      </div>
    </template>
  </main>
</template>
