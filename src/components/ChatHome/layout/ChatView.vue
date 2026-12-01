<!-- src/components/ChatHome/layout/ChatView.vue -->
<script setup lang="ts">
import { ref, computed } from "vue";
import HistoryBar from "../historyBar/HistoryBar.vue";
import ChatRoom from "../chat-room/ChatRoom.vue";
import ChatInput from "../chat-input/ChatInput.vue";
import { useMessagesStore } from "@/stores/messages";
import { useNodeStore } from "@/stores/node";
import { useChatSettingsStore } from "@/stores/chatSettings";
import type { ChatAttachment } from "@/config/chatInput";

const text = ref("");
const sending = ref(false);
const failed = ref<{text:string;attachments:ChatAttachment[]}>();

const messagesStore = useMessagesStore();
const nodeStore = useNodeStore();
const chatSettingsStore = useChatSettingsStore();

const inputWidthClass = computed(() => chatSettingsStore.getMaxWidthClass(0));

const handleSend = async (payload?: {
  text: string;
  attachments?: ChatAttachment[];
}) => {
  const contentText = payload?.text ?? text.value;
  const attachments = payload?.attachments ?? [];

  if (!contentText.trim() && attachments.length === 0) return;

  if (sending.value) return;
  const activeId = nodeStore.activeChatId;
  sending.value = true;
  failed.value = undefined;
  try {

  if (messagesStore.editingMessage) {
    await messagesStore.saveEditedMessage(messagesStore.editingMessage.id, {
      text: contentText,
      attachments,
    });
  } else {
    await messagesStore.sendFromChatInput(
      {
        text: contentText,
        attachments,
      },
      activeId,
    );
  }

  } catch {
    failed.value = {text:contentText,attachments};
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <div class="relative h-full w-full">
    <div class="relative isolate h-full w-full">
      <ChatRoom v-if="nodeStore.activeChatId" />
      <div v-else class="grid h-full place-content-center px-6 text-center text-on-surface">
        <h1 class="text-2xl font-semibold">Новый чат</h1>
        <p class="mt-2 text-sm opacity-75">Напишите первое сообщение, чтобы начать переписку.</p>
      </div>
    </div>

    <HistoryBar v-if="nodeStore.activeChatId" class="hidden md:flex" />

    <div
      class="composer absolute bottom-6 left-0 right-0 z-20 pointer-events-none flex justify-center px-4"
    >
      <div
        class="w-full pointer-events-auto transition-all duration-200"
        :class="inputWidthClass"
      >
        <p v-if="failed" role="alert" class="mb-2 rounded-lg bg-(--menu-bg) p-2 text-on-surface">Не удалось отправить сообщение. <button class="underline" @click="handleSend(failed)">Повторить</button></p>
        <ChatInput :inert="sending" @send="handleSend" v-model="text" />
      </div>
    </div>
  </div>
</template>
<style scoped>
@media(max-width:767px){.composer{bottom:max(8px,env(safe-area-inset-bottom));padding-inline:8px}.composer :deep(textarea){font-size:16px}}
</style>