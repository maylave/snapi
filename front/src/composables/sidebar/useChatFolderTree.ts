import { chatMenuConfig, folderMenuConfig } from '@/config/contextMenuConfigs'
import type { ChatFolderNode } from '@/types/chatFolder'
import type { MenuItem } from '@/types/contextMenu'
import type { Chat } from '@/types/message'
import { computed, nextTick, ref } from 'vue'

export interface ChatFolderTreeProps {
  node: ChatFolderNode
  depth: number
  chats: Chat[]
  activeChatId?: string | number
}

export type ChatFolderTreeEmits = {
  (e: 'select', chat: Chat): void
  (e: 'delete', id: string | number): void
  (e: 'delete-folder', id: string | number): void
  (e: 'rename', id: string | number, newName: string): void
  (e: 'update-chats', chats: Chat[]): void
  (e: 'add-subfolder', parentId: string, name: string): void
  (e: 'add-chat-here', folderId: string): void
}

export function useChatFolderTree(props: ChatFolderTreeProps, emit: ChatFolderTreeEmits) {
  const isExpanded = ref(false)
  const isCreatingSubfolder = ref(false)
  const newSubfolderName = ref('')
  const subfolderInput = ref<HTMLInputElement | null>(null)

  const isRenamingFolder = ref(false)
  const renameInputValue = ref('')
  const renameInputRef = ref<HTMLInputElement | null>(null)

  const renamingChatId = ref<string | number | null>(null)

  type ContextTarget = { type: 'folder' | 'chat'; id: string | number }
  const contextMenu = ref<{
    visible: boolean
    x: number
    y: number
    target: ContextTarget | null
  }>({
    visible: false,
    x: 0,
    y: 0,
    target: null,
  })

  const resolvedChats = computed(() =>
    props.node.chatIds
      .map((id) => props.chats.find((c) => String(c.id) === String(id)))
      .filter((c): c is Chat => !!c),
  )

  const toggle = () => {
    isExpanded.value = !isExpanded.value
  }

  const startCreateSubfolder = async (e?: MouseEvent) => {
    e?.stopPropagation()
    isExpanded.value = true
    isCreatingSubfolder.value = true
    newSubfolderName.value = ''
    await nextTick()
    subfolderInput.value?.focus()
  }

  const confirmCreateSubfolder = () => {
    const name = newSubfolderName.value.trim()
    if (name) emit('add-subfolder', props.node.id, name)
    isCreatingSubfolder.value = false
    newSubfolderName.value = ''
  }

  const startRenameFolder = () => {
    isRenamingFolder.value = true
    renameInputValue.value = props.node.name
    nextTick(() => renameInputRef.value?.focus())
  }

  const confirmRenameFolder = () => {
    const name = renameInputValue.value.trim()
    if (name && name !== props.node.name) emit('rename', props.node.id, name)
    isRenamingFolder.value = false
  }

  const handleContextMenu = (e: MouseEvent, target: ContextTarget) => {
    e.preventDefault()
    contextMenu.value = { visible: true, x: e.clientX, y: e.clientY, target }
  }

  const closeContextMenu = () => {
    contextMenu.value.visible = false
    contextMenu.value.target = null
  }

  const contextMenuItems = computed<MenuItem[]>(() => {
    const t = contextMenu.value.target
    if (!t) return []

    if (t.type === 'folder') {
      const folderActions = {
        onRename: () => startRenameFolder(),
        onCreateSubfolder: () => startCreateSubfolder(),
        onAddChat: (folderId: string | number) => emit('add-chat-here', String(folderId)),
        onDelete: (folderId: string | number) => emit('delete-folder', folderId),
      }
      return folderMenuConfig({ id: t.id }, folderActions)
    }

    const chatTarget = props.chats.find((c) => String(c.id) === String(t.id))
    if (!chatTarget) return []

    const chatActions = {
      onRename: (chatId: string | number) => {
        renamingChatId.value = chatId
      },
      onMove: (chatId: string | number) => console.log('Move', chatId),
      onDelete: (chatId: string | number) => handleChildDelete(chatId),
    }
    return chatMenuConfig(chatTarget, chatActions)
  })

  const handleChildRename = (id: string | number, newName: string) => {
    const index = props.chats.findIndex((c) => String(c.id) === String(id))
    if (index !== -1) {
      const updated = [...props.chats]
      const chat = updated[index]!
      updated[index] = { ...chat, title: newName }
      emit('update-chats', updated)
    }
    renamingChatId.value = null
  }

  const handleChildDelete = (id: string | number) => {
    const updated = props.chats.filter((c) => String(c.id) !== String(id))
    emit('update-chats', updated)
  }

  const handleChildSelect = (chat: Chat) => emit('select', chat)

  return {
    isExpanded,
    isCreatingSubfolder,
    newSubfolderName,
    subfolderInput,
    isRenamingFolder,
    renameInputValue,
    renameInputRef,
    renamingChatId,
    contextMenu,
    resolvedChats,
    contextMenuItems,
    toggle,
    startCreateSubfolder,
    confirmCreateSubfolder,
    startRenameFolder,
    confirmRenameFolder,
    handleContextMenu,
    closeContextMenu,
    handleChildRename,
    handleChildDelete,
    handleChildSelect,
  }
}
