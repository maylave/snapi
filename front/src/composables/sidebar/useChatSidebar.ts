import type { Chat } from '@/types/message'
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useChatList } from './useChatList'
import { useFolderManagement } from './useFolderManagement'

// ✅ ГЛОБАЛЬНАЯ ПЕРЕМЕННАЯ: теперь доступна везде напрямую
export const globalRenamingChatId = ref<string | null>(null)

interface UseChatSidebarProps {
  items: Chat[]
  activeChatId?: string | number
  loading?: boolean
  collapsed?: boolean
}

type SidebarEmits = {
  (e: 'select', chat: Chat): void
  (e: 'create', chat: Chat): void
  (e: 'delete', id: string | number): void
  (e: 'update-chats', chats: Chat[]): void
  (e: 'update:collapsed', value: boolean): void
}

export function useChatSidebar(props: UseChatSidebarProps, emit: SidebarEmits) {
  const chatList = useChatList(props, emit)
  const folderManager = useFolderManagement()

  const isCreatingRootFolder = ref(false)
  const newRootFolderName = ref('')
  const rootFolderInput = ref<HTMLInputElement | null>(null)

  let unsubscribeSync: (() => void) | undefined

  onMounted(async () => {
    if (!props.loading && props.items.length === 0) {
      try {
        const chats = await window.api.chats.getAll()
        emit('update-chats', chats)
      } catch (e) {
        console.error('Failed to load chats:', e)
      }
    }

    if (typeof window !== 'undefined' && window.api?.sync?.onSyncDataUpdated) {
      unsubscribeSync = window.api.sync.onSyncDataUpdated(async () => {
        try {
          const updatedChats = await window.api.chats.getAll()
          emit('update-chats', updatedChats)
        } catch (e) {
          console.error('Failed to reload chats after sync:', e)
        }
      })
    }
  })

  onUnmounted(() => {
    if (unsubscribeSync) {
      unsubscribeSync()
    }
  })

  const ungroupedItems = computed(() => {
    const placedIds = new Set(folderManager.getAllPlacedChatIds())
    const base = props.items.filter((chat) => !placedIds.has(String(chat.id)))
    return chatList.getFilteredChats(base)
  })

  const filteredCount = computed(() => ungroupedItems.value.length)
  const toggleCollapsed = () => emit('update:collapsed', !props.collapsed)

  const startCreateRootFolder = async () => {
    isCreatingRootFolder.value = true
    newRootFolderName.value = ''
    await nextTick()
    rootFolderInput.value?.focus()
  }

  const confirmCreateRootFolder = async () => {
    const success = await folderManager.createRootFolder(newRootFolderName.value)
    if (success || !newRootFolderName.value.trim()) cancelCreateRootFolder()
  }

  const cancelCreateRootFolder = () => {
    isCreatingRootFolder.value = false
    newRootFolderName.value = ''
  }

  const handleDeleteFolder = async (folderId: string) => {
    const folder = folderManager.findFolder(folderId)
    if (folder) {
      const extractChatIds = (node: typeof folder): string[] => {
        return node.children.reduce(
          (acc: string[], child) => acc.concat(extractChatIds(child)),
          [...node.chatIds],
        )
      }
      const chatIdsToDelete = extractChatIds(folder)
      await folderManager.handleDeleteFolder(folderId)

      if (chatIdsToDelete.length > 0) {
        const updatedChats = props.items.filter((c) => !chatIdsToDelete.includes(String(c.id)))
        emit('update-chats', updatedChats)
        for (const chatId of chatIdsToDelete) {
          window.api.chats.delete(chatId).catch(console.error)
          emit('delete', chatId)
        }
      }
    }
  }

  // ✅ СОЗДАНИЕ В ПАПКЕ
  const handleAddChatInFolder = async (folderId: string) => {
    try {
      const chat = await chatList.createNewChat('Новый чат', folderId)
      if (chat) {
        await folderManager.assignChatToFolder(folderId, String(chat.id))
        globalRenamingChatId.value = String(chat.id) // Триггерим глобальную переменную
      }
    } catch (error) {
      console.error('Error creating chat in folder:', error)
    }
  }

  // ✅ СОЗДАНИЕ БЕЗ ПАПКИ
  const handleCreateChat = async () => {
    try {
      const chat = await chatList.createNewChat('Новый чат', null)
      if (chat) {
        globalRenamingChatId.value = String(chat.id) // Триггерим глобальную переменную
      }
    } catch (error) {
      console.error('Error creating root chat:', error)
    }
  }

  // ✅ ПЕРЕИМЕНОВАНИЕ
  const handleRenameChat = async (id: string | number, newTitle: string) => {
    try {
      if (window.api.chats.rename) {
        await window.api.chats.rename(String(id), newTitle)
        const updatedChats = props.items.map((c) =>
          String(c.id) === String(id) ? { ...c, title: newTitle } : c,
        )
        emit('update-chats', updatedChats)
      }
    } catch (e) {
      console.error('Failed to rename chat:', e)
    }
    globalRenamingChatId.value = null // Сбрасываем статус
  }

  const startRenameChat = (id: string | number) => {
    globalRenamingChatId.value = String(id)
  }

  return {
    searchQuery: chatList.searchQuery,
    ungroupedItems,
    filteredCount,

    handleCreateChat,
    handleDeleteChat: chatList.handleDeleteChat,
    handleRenameChat,
    startRenameChat,
    renamingChatId: globalRenamingChatId,

    folders: folderManager.folders,
    handleAddSubfolder: folderManager.createSubfolder,
    handleAddChatInFolder,
    handleDeleteFolder,
    handleRenameFolder: folderManager.handleRenameFolder,
    handleMoveItem: folderManager.handleMoveItem,

    isCreatingRootFolder,
    newRootFolderName,
    rootFolderInput,
    toggleCollapsed,
    startCreateRootFolder,
    confirmCreateRootFolder,
    cancelCreateRootFolder,
  }
}
