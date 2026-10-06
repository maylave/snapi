import type { Chat } from '@/types/message'
import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useChatStore = defineStore('chatList', () => {
  // Читаем сохраненный ID при загрузке
  const savedChatId = localStorage.getItem('user_active_chat_id')
  const activeChatId = ref<string | null>(savedChatId)

  // Функция для обновления активного чата
  const setActiveChat = (chat: Chat) => {
    activeChatId.value = String(chat.id)
    localStorage.setItem('user_active_chat_id', String(chat.id))
  }

  return {
    activeChatId,
    setActiveChat,
  }
})
