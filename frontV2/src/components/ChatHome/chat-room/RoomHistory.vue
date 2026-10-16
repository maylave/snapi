<!-- src/components/ChatHome/chat-room/RoomHistory.vue -->
<script setup lang="ts">
import { computed, watch, ref } from "vue";
import { storeToRefs } from "pinia";
import RoomMessage from "../message/RoomMessage.vue";
import { useMessagesStore } from "@/stores/messages";
import { useNodeStore } from "@/stores/node";
import { useContextMenuStore } from "@/stores/contexMenu";
import type { Message } from "@/types/message";
import { getMessageMenuItems } from "@/config/contextMenu/messageContext.ts";
const messagesStore = useMessagesStore();
const nodeStore = useNodeStore();
const contextMenu = useContextMenuStore(); // 2. Инициализируем стор

const { messages } = storeToRefs(messagesStore);
const isLoading = ref(true);

// 3. Обработчик вызова меню по правому клику на сообщение
function handleContextMenu(event: MouseEvent, message: Message) {
  // Определяем пункты меню для конкретного сообщения
  const handlers = {
    onReply: (msg: Message) => {
      console.log("Ответить на:", msg.id);
    },
    onEdit: (msg: Message) => {
      console.log("Редактировать:", msg.id);
    },
    onDelete: (msg: Message) => {
      console.log("Удалить:", msg.id);
    },
  };
  const items = getMessageMenuItems(message, handlers, "full");
  contextMenu.open(event, items, "full");
}

watch(
  () => nodeStore.activeChatId,
  async (newChatId) => {
    if (newChatId) {
      isLoading.value = true;
      try {
        await messagesStore.loadMessages(newChatId);
      } finally {
        isLoading.value = false;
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
</script>

<template>
  <!-- При клике в пустоту закрываем меню (если открыто) -->
  <div
    class="flex flex-col justify-end min-h-full gap-3 relative"
    @click="contextMenu.close"
  >
    <!-- Скелетная анимация загрузки -->
    <template v-if="isLoading">
      <div class="flex flex-col gap-4 w-full animate-pulse mb-2">
        <div
          class="self-start w-2/3 max-w-sm rounded-2xl rounded-bl-sm bg-white/10 h-16"
        ></div>
        <div
          class="self-end w-1/2 max-w-sm rounded-2xl rounded-br-sm bg-sky-500/20 h-12 mt-4"
        ></div>
      </div>
    </template>

    <!-- Реальные сообщения -->
    <template v-else>
      <RoomMessage
        v-for="message in currentMessages"
        :key="message.id"
        :message="message"
        @contextmenu="handleContextMenu"
      />
    </template>

    <!-- 4. Рендерим само контекстное меню, когда оно открыто -->
    <div
      v-if="contextMenu.isOpen"
      class="fixed z-50 bg-gray-900 border border-gray-700 rounded-lg shadow-xl py-1.5 w-48 text-white select-none"
      :style="contextMenu.style"
      @click.stop
    >
      <div
        v-for="(item, index) in contextMenu.menuItems"
        :key="index"
        class="px-4 py-2 text-sm hover:bg-gray-800 cursor-pointer transition-colors"
        :class="{ 'opacity-50 cursor-not-allowed': item.disabled }"
        @click="contextMenu.runItem(item)"
      >
        {{ item.label }}
      </div>
    </div>
  </div>
</template>
