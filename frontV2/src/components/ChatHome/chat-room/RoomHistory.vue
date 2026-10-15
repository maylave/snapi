<!-- src/components/ChatHome/chat-room/RoomHistory.vue -->
<script setup lang="ts">
import { computed, watch, ref } from "vue";
import { storeToRefs } from "pinia";
import RoomMessage from "../message/RoomMessage.vue";
import { useMessagesStore } from "@/stores/messages";
import { useNodeStore } from "@/stores/node";

const messagesStore = useMessagesStore();
const nodeStore = useNodeStore();
const { messages } = storeToRefs(messagesStore);

// Состояние загрузки для скелетона
const isLoading = ref(true);

// При смене активного чата в сайдбаре — подгружаем историю для него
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

// Фильтруем сообщения строго для текущего активного чата
const currentMessages = computed(() => {
  return messages.value.filter(
    (message) => message.chatId === nodeStore.activeChatId,
  );
});
</script>

<template>
  <div class="flex flex-col justify-end min-h-full gap-3">
    <!-- Скелетная анимация загрузки (имитация переписки) -->
    <template v-if="isLoading">
      <div class="flex flex-col gap-4 w-full animate-pulse mb-2">
        <!-- Чужое сообщение (слева) -->
        <div
          class="self-start w-2/3 max-w-sm rounded-2xl rounded-bl-sm bg-white/10 h-16"
        ></div>

        <!-- Чужое сообщение короткое -->
        <div
          class="self-start w-1/3 max-w-sm rounded-2xl rounded-bl-sm bg-white/10 h-10 mt-1"
        ></div>

        <!-- Свое сообщение (справа) -->
        <div
          class="self-end w-1/2 max-w-sm rounded-2xl rounded-br-sm bg-sky-500/20 h-12 mt-4"
        ></div>

        <!-- Чужое сообщение -->
        <div
          class="self-start w-3/4 max-w-sm rounded-2xl rounded-bl-sm bg-white/10 h-20 mt-4"
        ></div>

        <!-- Свое сообщение (справа) -->
        <div
          class="self-end w-2/3 max-w-sm rounded-2xl rounded-br-sm bg-sky-500/20 h-16 mt-4"
        ></div>
      </div>
    </template>

    <!-- Реальные сообщения -->
    <template v-else>
      <RoomMessage
        v-for="message in currentMessages"
        :key="message.id"
        :message="message"
      />
    </template>
  </div>
</template>
