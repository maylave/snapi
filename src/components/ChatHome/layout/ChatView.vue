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
import { routeChat } from "@/services/chatRouting";
import type { ChatAttachment } from "@/config/chatInput";

const text = ref("");
type Submission = {
  text: string;
  attachments: ChatAttachment[];
  chatId: string;
  messageId?: string;
};
const submission = ref<Submission>();
const failed = ref<Submission>();
const smartRouting = ref(false);
const routePending = ref<{ draft: Submission; plan: ReturnType<typeof routeChat> }>();
const creatingChat = ref(false);
const routeError = ref("");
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
  if (!smartRouting.value || editing) {
    void submit(draft);
    return;
  }
  routeError.value = "";
  routePending.value = {
    draft,
    plan: routeChat(draft.text, draft.attachments.map(item => item.title), nodeStore.nodes),
  };
}

async function confirmRoute(create: boolean, selectedChatId?: string) {
  const pending = routePending.value;
  if (!pending || creatingChat.value || sending.value) return;
  let id = create ? undefined : selectedChatId ?? pending.plan.target?.id ?? pending.draft.chatId;
  if (create) {
    creatingChat.value = true;
    try {
      const current = nodeStore.nodes.find(node => node.id === pending.draft.chatId);
      const chat = await nodeStore.createNode({
        type: "chat", label: pending.plan.title, parentId: current?.parentId, requireServer: true,
      });
      id = chat?.id;
    } catch {
      id = undefined;
    } finally {
      creatingChat.value = false;
    }
  }
  if (!id || !nodeStore.nodes.some(node => node.type === "chat" && node.id === id)) {
    routeError.value = "Чат недоступен. Выберите создание нового чата или вернитесь к сообщению.";
    return;
  }
  routePending.value = undefined;
  await submit({ ...pending.draft, chatId: id });
}

</script>

<template>
  <div class="relative h-full w-full"
    @dragenter="enterFileDrop" @dragleave="leaveFileDrop"
    @dragover="allowFileDrop" @drop.capture="attachDroppedFiles">
    <div class="relative isolate h-full w-full">
      <ChatRoom v-if="nodeStore.activeChatId" :typing-names="Array.from(peers.keys(), deviceNames.label)" />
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
        <p v-if="failed" role="alert" class="mb-2 rounded-lg bg-(--menu-bg) p-2 text-on-surface">
          {{ failed.messageId ? "Не удалось сохранить изменения." : "Не удалось отправить сообщение." }}
          <button type="button" class="underline" @click="submit(failed)">Повторить</button>
        </p>
        <label class="inline-flex items-center gap-2 rounded-lg bg-(--menu-bg) px-2 py-1 text-sm text-on-surface">
          <input v-model="smartRouting" type="checkbox" />
          Подбирать чат
        </label>
        <div v-if="routePending" class="my-2 rounded-lg bg-(--menu-bg) p-2 text-sm text-on-surface">
          <p v-if="routePending.plan.target">Предложенный чат: {{ routePending.plan.target.path }}</p>
          <p v-else-if="routePending.plan.alternatives.length">Подходят несколько чатов. Выберите один.</p>
          <p v-else>Подходящий чат не определён</p>
          <p v-if="routeError" role="alert">{{ routeError }}</p>
          <div class="mt-1 flex flex-wrap gap-3">
            <button v-for="candidate in routePending.plan.alternatives" :key="candidate.id"
              type="button" class="underline" :disabled="creatingChat"
              @click="confirmRoute(false, candidate.id)">
              {{ candidate.path }}
            </button>
            <button v-if="routePending.plan.target || (routePending.draft.chatId && !routePending.plan.alternatives.length)" type="button" class="underline"
              :disabled="creatingChat" @click="confirmRoute(false)">
              {{ routePending.plan.target ? 'Отправить в предложенный чат' : 'Отправить в текущий чат' }}
            </button>
            <button type="button" class="underline" :disabled="creatingChat" @click="confirmRoute(true)">
              Создать «{{ routePending.plan.title }}» и отправить
            </button>
            <button type="button" class="underline" :disabled="creatingChat" @click="routePending = undefined">Отменить отправку</button>
          </div>
        </div>
        <ChatInput ref="chatInput" :inert="sending || !!routePending" @send="handleSend" @typing="onTyping" v-model="text" />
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
</style>