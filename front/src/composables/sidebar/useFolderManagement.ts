import { useChatFolders } from '@/composables/useChatFolders'
import type { DraggedItem } from '../useDragDrop'

export function useFolderManagement() {
  const {
    folders,
    createFolder,
    deleteFolder,
    renameFolder,
    addChatToFolder,
    removeChatFromFolder,
    getAllPlacedChatIds,
    loadFolders,
    moveFolder,
    moveChat,
    findFolder,
  } = useChatFolders()

  loadFolders()

  const createRootFolder = async (name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return false

    try {
      await createFolder(null, trimmed)
      return true
    } catch (e) {
      console.error('Failed to create root folder:', e)
      return false
    }
  }

  const createSubfolder = async (parentId: string, name: string) => {
    try {
      await createFolder(parentId, name)
    } catch (e) {
      console.error('Failed to create subfolder:', e)
    }
  }

  const handleDeleteFolder = async (id: string) => {
    try {
      await deleteFolder(id)
    } catch (e) {
      console.error('Failed to delete folder:', e)
    }
  }

  const handleRenameFolder = async (id: string, name: string) => {
    try {
      await renameFolder(id, name)
    } catch (e) {
      console.error('Failed to rename folder:', e)
    }
  }

  const assignChatToFolder = async (folderId: string, chatId: string) => {
    await addChatToFolder(folderId, chatId)
  }

  const unassignChatFromFolder = (folderId: string, chatId: string) => {
    removeChatFromFolder(folderId, chatId)
  }

  const handleMoveItem = async (dragged: DraggedItem, targetFolderId: string | null) => {
    try {
      if (dragged.type === 'chat') {
        await moveChat(dragged.id, dragged.sourceFolderId, targetFolderId)
      } else if (dragged.type === 'folder') {
        await moveFolder(dragged.id, targetFolderId)
      }
    } catch (e) {
      console.error('Move failed:', e)
    }
  }

  return {
    folders,
    getAllPlacedChatIds,
    createRootFolder,
    createSubfolder,
    handleDeleteFolder,
    handleRenameFolder,
    assignChatToFolder,
    unassignChatFromFolder,
    handleMoveItem,
    findFolder,
  }
}
