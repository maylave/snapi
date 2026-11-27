<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { getPluginChatView } from "@/services/plugins/api/chatTypes";
import type { AppNode } from "@/types/chat";
import ChatView from "@/components/ChatHome/layout/ChatView.vue";
import ChatWorkspaceEditor from "./ChatWorkspaceEditor.vue";
import CodeWorkspace from "./CodeWorkspace.vue";
import { workspaceNavigation } from "@/components/ChatHome/layout/workspaceNavigation";
import RoomHeader from "@/components/ChatHome/chat-room/RoomHeader.vue";

defineEmits<{ finished: [] }>();
const props = defineProps<{ chat: AppNode; chatType: string }>();
const showMessages = ref(false);
watch(workspaceNavigation, (request) => {
  if (request?.chatId === props.chat.id) showMessages.value = request.action === "messages";
}, { immediate: true });
const builtInKind = computed(() => {
  if (props.chatType === "table") return "table";
  if (props.chatType === "constructor") return "constructor";
  return undefined;
});
const pluginView = computed(() => getPluginChatView(props.chatType));
</script>

<template>
  <CodeWorkspace v-if="builtInKind === 'constructor' && !showMessages" :chat="chat" @messages="showMessages = true" @saved="$emit('finished')">
    <ChatWorkspaceEditor v-if="chat.metaDate.chat?.workspace?.blocks?.length" :chat="chat" kind="constructor" />
  </CodeWorkspace>
  <ChatView v-else-if="!builtInKind && !pluginView" />
  <div v-else class="flex h-full min-w-0 flex-col">
    <div v-show="showMessages" class="relative min-h-0 flex-1">
      <ChatView v-if="showMessages" />
    </div>
    <div v-show="!showMessages" class="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-4 px-4 pb-4 pt-4">
      <RoomHeader />
      <div class="min-h-0 flex-1 overflow-auto rounded-2xl border border-(--menu-border) bg-(--menu-bg) p-4 text-on-surface">
        <ChatWorkspaceEditor v-if="builtInKind" :chat="chat" :kind="builtInKind" @saved="$emit('finished')" />
        <component v-else :is="pluginView" :chat-id="chat.id" :chat-label="chat.label" />
      </div>
    </div>
    <div v-if="builtInKind !== 'constructor'" class="mx-auto mb-3 flex w-full max-w-6xl gap-2 px-4">
      <button type="button" :aria-pressed="!showMessages" class="rounded-lg border border-(--menu-border) bg-(--menu-bg) px-3 py-1.5 text-sm text-on-surface aria-pressed:border-accent" @click="showMessages = false">Пространство</button>
      <button type="button" :aria-pressed="showMessages" class="rounded-lg border border-(--menu-border) bg-(--menu-bg) px-3 py-1.5 text-sm text-on-surface aria-pressed:border-accent" @click="showMessages = true">Сообщения</button>
    </div>
  </div>
</template>
