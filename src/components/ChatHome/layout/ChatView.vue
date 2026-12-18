<!-- src/components/ChatHome/layout/ChatView.vue -->
<script setup lang="ts">
import { ref, computed, watch } from "vue";
import HistoryBar from "../historyBar/HistoryBar.vue";
import ChatRoom from "../chat-room/ChatRoom.vue";
import ChatInput from "../chat-input/ChatInput.vue";
import { useMessagesStore } from "@/stores/messages";
import { useNodeStore } from "@/stores/node";
import { useDeviceNamesStore } from "@/stores/deviceNames";
import { useChatTyping } from "@/composables/useChatTyping";
import { useChatSettingsStore } from "@/stores/chatSettings";
import type { ChatAttachment } from "@/config/chatInput";

defineProps<{ compact?: boolean }>();
const text = ref("");
type Submission = {
  text: string;
  attachments: ChatAttachment[];
  chatId: string;
  messageId?: string;
};
const submission = ref<Submission>();
const failed = ref<Submission>();
const sending = computed(() => !!submission.value);

const messagesStore = useMessagesStore();
const nodeStore = useNodeStore();
const chatSettingsStore = useChatSettingsStore();
const deviceNames = useDeviceNamesStore();
const { peers, onTyping, stopTyping } = useChatTyping(() => nodeStore.activeChatId);
watch(() => messagesStore.editingMessage, message => {
  if (message) stopTyping();
});

const chatInput = ref<InstanceType<typeof ChatInput>>();
const dragDepth = ref(0);

function isFileDrag(event: DragEvent) {
  return event.dataTransfer?.types.includes("Files") === true;
}

function enterFileDrop(event: DragEvent) {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  dragDepth.value++;
}

function leaveFileDrop(event: DragEvent) {
  if (!isFileDrag(event)) return;
  dragDepth.value = Math.max(0, dragDepth.value - 1);
}

function allowFileDrop(event: DragEvent) {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = sending.value ? "none" : "copy";
}

function attachDroppedFiles(event: DragEvent) {
  if (!isFileDrag(event) && !event.dataTransfer?.files.length) return;
  event.preventDefault();
  event.stopPropagation();
  dragDepth.value = 0;
  if (!sending.value && event.dataTransfer) {
    chatInput.value?.addFiles(Array.from(event.dataTransfer.files));
  }
}

const inputWidthClass = computed(() => chatSettingsStore.getMaxWidthClass(0));

async function submit(draft: Submission) {
  if (sending.value || (!draft.text.trim() && !draft.attachments.length)) return;
  stopTyping();
  submission.value = draft;
  failed.value = undefined;
  try {
    if (draft.messageId) {
      await messagesStore.saveEditedMessage(draft.messageId, draft, draft.chatId);
    } else {
      await messagesStore.sendFromChatInput(draft, draft.chatId);
    }
  } catch {
    failed.value = draft;
  } finally {
    submission.value = undefined;
  }
}

function handleSend(payload: { text: string; attachments: ChatAttachment[] }) {
  const editing = messagesStore.editingMessage;
  const draft: Submission = {
    ...payload,
    chatId: editing?.chatId ?? nodeStore.activeChatId,
    messageId: editing?.id,
  };
  void submit(draft);
}

</script>

<template>
  <div class="relative h-full w-full"
    @dragenter="enterFileDrop" @dragleave="leaveFileDrop"
    @dragover="allowFileDrop" @drop.capture="attachDroppedFiles">
    <div class="relative isolate h-full w-full">
      <ChatRoom :compact="compact" v-if="nodeStore.activeChatId" :typing-names="Array.from(peers.keys(), deviceNames.label)" />
      <div v-else class="grid h-full place-content-center px-6 text-center text-on-surface">
        <slot name="empty">
        <h1 class="text-2xl font-semibold">Новый чат</h1>
        <p class="mt-2 text-sm opacity-75">Напишите первое сообщение, чтобы начать переписку.</p>
        </slot>
      </div>
    </div>

    <HistoryBar v-if="nodeStore.activeChatId" class="hidden md:flex" />

    <div
      :class="{ 'compact-composer': compact }" class="composer absolute bottom-6 left-0 right-0 z-20 pointer-events-none flex justify-center px-4"
    >
      <div
        class="w-full pointer-events-auto transition-all duration-200"
        :class="inputWidthClass"
      >
        <p v-if="failed" role="alert" class="mb-2 rounded-lg bg-(--menu-bg) p-2 text-on-surface">
          {{ failed.messageId ? "Не удалось сохранить изменения." : "Не удалось отправить сообщение." }}
          <button type="button" class="underline" @click="submit(failed)">Повторить</button>
        </p>
        <ChatInput :compact="compact" :placeholder="compact ? 'Введите сообщение' : undefined" ref="chatInput" :inert="sending" @send="handleSend" @typing="onTyping" v-model="text" />
      </div>
    </div>
    <div v-if="dragDepth > 0 && !sending" role="status"
      class="pointer-events-none absolute inset-3 z-50 grid place-items-center rounded-2xl border-2 border-dashed border-(--color-accent) bg-(--color-surface-container)/90 px-4 text-center text-on-surface">
      <span class="rounded-xl bg-(--menu-bg) px-4 py-3 font-medium">Отпусти файлы, чтобы прикрепить их</span>
    </div>
  </div>
</template>
<style scoped>
@media(max-width:767px){.composer{bottom:max(8px,env(safe-area-inset-bottom));padding-inline:8px}.composer :deep(textarea){font-size:16px}}
.composer.compact-composer { bottom: 6px; padding-inline: 6px; }
</style>
