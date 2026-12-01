<!-- src/components/ChatHome/layout/LayoutMain.vue -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ChatView from '@/components/ChatHome/layout/ChatView.vue'
import { workspaceNavigation } from '@/components/ChatHome/layout/workspaceNavigation'
import TypedChatView from './TypedChatView.vue'
import { useNodeStore } from '@/stores/node'


const emit=defineEmits<{conversation:[value:boolean]}>();
const nodeStore = useNodeStore()
const configuring = ref(false)
const activeChat = computed(() =>
  nodeStore.nodes.find((node) => node.id === nodeStore.activeChatId && node.type === "chat"),
)
const chatType = computed(() => {
  const saved = activeChat.value?.metaDate.chat?.chatType
  const table = activeChat.value?.metaDate.chat?.workspace?.table
  if (saved === "table" && !table?.rows.length) return "constructor"
  return saved === "design" ? "constructor" : saved ?? "standard"
})

watch([configuring,chatType,activeChat],([editing,type,chat])=>{
  emit("conversation",!chat || (!editing && type==="standard"));
},{immediate:true});
watch(() => nodeStore.activeChatId, () => { configuring.value = false })
watch(workspaceNavigation, (request) => {
  if (!request || request.chatId !== nodeStore.activeChatId) return
  configuring.value = request.action === 'code' && chatType.value !== 'constructor'
}, { immediate: true })
</script>

<template>
  <main class="relative h-full w-full overflow-hidden bg-background">
    <TypedChatView
        v-if="activeChat && configuring" :key="activeChat.id" :chat="activeChat" chat-type="constructor" @finished="configuring = false" />
      <TypedChatView v-else-if="activeChat && chatType !== 'standard'"
        :key="`${activeChat.id}:${chatType}`"
        :chat="activeChat"
        :chat-type="chatType"
      />
      <ChatView v-else />
      <button v-if="activeChat && !configuring && chatType !== 'constructor'" class="absolute bottom-1 left-4 z-20 rounded-lg bg-(--menu-bg) px-3 py-1 text-xs text-on-surface" @click="configuring = true">Настроить экран</button>
  </main>
</template>
