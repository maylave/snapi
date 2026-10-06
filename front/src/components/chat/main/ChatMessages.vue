<script lang="ts" setup>
import ChatMessage from '@/components/chat/ChatMessage.vue'
import type { Message } from '@/types/message'

defineProps<{
  messages: Message[]
}>()


const emit = defineEmits<{
  (e: 'delete-message', id: number): void
  (e: 'toggle-label', id: number, labelType: string, action: 'add' | 'remove'): void
}>()
</script>

<template>
  <!-- Классы скролла теперь на родителе в ChatWindow -->
  <div class="flex flex-col gap-3 w-full max-w-5xl mx-auto mt-auto">
    <ChatMessage
      v-for="message in messages"
      :key="message.id"
      :message="message"
      @delete-message="emit('delete-message', $event)"
      @toggle-label="(id, type, action) => emit('toggle-label', id, type, action)" 
    />
  

    <div v-if="messages.length === 0" class="flex items-center justify-center py-10 opacity-50">
      <div class="text-center text-sky-50/40">
        <p class="text-sm">Здесь будут ваши заметки и файлы</p>
      </div>
    </div>
  </div>
</template>