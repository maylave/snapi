// src/composables/useChatList.ts
import type { Chat } from '@/types/message'
import { ref } from 'vue'

interface UseChatListProps {
  items: Chat[]
}

type ChatListEmits = {
  (e: 'select', chat: Chat): void
  (e: 'create', chat: Chat): void
  (e: 'delete', id: string | number): void
  (e: 'update-chats', chats: Chat[]): void
}

export function useChatList(props: UseChatListProps, emit: ChatListEmits) {
  const searchQuery = ref('')

  // Фильтрация по поиску (без учета папок, это делает сайдбар)
  const getFilteredChats = (chats: Chat[]) => {
    if (!searchQuery.value) return chats
    const query = searchQuery.value.toLowerCase()
    return chats.filter((chat) => (chat.title || '').toLowerCase().includes(query))
  }

  const createNewChat = async (title = 'Новый чат', folderId?: string) => {
    const newId = crypto.randomUUID()
    const newChat = await window.api.chats.create({ id: newId, title })

    emit('update-chats', [...props.items, newChat])

    if (folderId) {
      await window.api.folders.addChat(folderId, String(newChat.id))
    }

    emit('create', newChat)
    emit('select', newChat)
    searchQuery.value = ''

    return newChat
  }

  const handleCreateChat = async () => {
    try {
      await createNewChat()
    } catch (error) {
      console.error('Error creating chat:', error)
    }
  }

  const handleDeleteChat = async (id: string | number) => {
    try {
      await window.api.chats.delete(String(id))
      const updated = props.items.filter((c) => String(c.id) !== String(id))
      emit('update-chats', updated)
      emit('delete', id)
    } catch (error) {
      console.error('Error deleting chat:', error)
    }
  }

  return {
    searchQuery,
    getFilteredChats,
    createNewChat,
    handleCreateChat,
    handleDeleteChat,
  }
}
