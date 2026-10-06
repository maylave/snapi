import type { ChatFolderNode } from '@/types/chatFolder'
import { inject, provide, ref } from 'vue'

const FOLDERS_KEY = Symbol('chatFolders')

export interface ChatFoldersState {
  folders: ReturnType<typeof ref<ChatFolderNode[]>>
  loaded: ReturnType<typeof ref<boolean>>
  loadFolders: () => Promise<void>
  createFolder: (parentId: string | null, name: string) => Promise<ChatFolderNode>
  deleteFolder: (id: string) => Promise<void>
  renameFolder: (id: string, name: string) => Promise<void>
  addChatToFolder: (folderId: string, chatId: string) => Promise<void>
  removeChatFromFolder: (folderId: string, chatId: string) => void
  getAllPlacedChatIds: () => string[]
  findFolder: (id: string) => ChatFolderNode | undefined
  moveFolder: (folderId: string, targetParentId: string | null) => Promise<void>
  moveChat: (
    chatId: string,
    sourceFolderId: string | null,
    targetFolderId: string | null,
  ) => Promise<void>
}

type FlatFolder = {
  id: string
  name: string
  parentId: string | null
  icon?: string
  color?: string
  expanded?: boolean
}

function buildTree(flatFolders: FlatFolder[]): ChatFolderNode[] {
  const nodeMap = new Map<string, ChatFolderNode>()

  for (const f of flatFolders) {
    nodeMap.set(f.id, {
      id: f.id,
      name: f.name,
      chatIds: [],
      children: [],
    })
  }

  const roots: ChatFolderNode[] = []
  for (const f of flatFolders) {
    const node = nodeMap.get(f.id)!
    if (f.parentId && nodeMap.has(f.parentId)) {
      nodeMap.get(f.parentId)!.children.push(node)
    } else {
      roots.push(node)
    }
  }

  return roots
}

export function useChatFolders(): ChatFoldersState {
  const injected = inject<ChatFoldersState | undefined>(FOLDERS_KEY, undefined)
  if (injected) return injected

  const folders = ref<ChatFolderNode[]>([])
  const loaded = ref(false)

  async function loadFolders() {
    if (loaded.value) return

    try {
      const flatFolders = await window.api.folders.getAll()
      const tree = buildTree(flatFolders as unknown as FlatFolder[])

      async function fillChatIds(nodes: ChatFolderNode[]) {
        for (const node of nodes) {
          const links = await window.api.folders.getChats(node.id)
          node.chatIds = links.map((l) => l.chatId)
          await fillChatIds(node.children)
        }
      }
      await fillChatIds(tree)

      folders.value = tree
      loaded.value = true
    } catch (e) {
      console.error('Failed to load folders:', e)
    }
  }

  function findFolder(
    id: string,
    list: ChatFolderNode[] = folders.value,
  ): ChatFolderNode | undefined {
    for (const node of list) {
      if (node.id === id) return node
      const found = findFolder(id, node.children)
      if (found) return found
    }
    return undefined
  }

  function removeNodeFromTree(id: string, list: ChatFolderNode[] = folders.value) {
    const index = list.findIndex((n) => n.id === id)
    if (index !== -1) {
      list.splice(index, 1)
      return true
    }
    for (const node of list) {
      if (removeNodeFromTree(id, node.children)) return true
    }
    return false
  }

  function isDescendant(folderId: string, targetId: string, list = folders.value): boolean {
    const folder = findFolder(folderId, list)
    if (!folder) return false
    if (folder.children.some((c) => c.id === targetId)) return true
    return folder.children.some((c) => isDescendant(c.id, targetId, folder.children))
  }

  async function createFolder(parentId: string | null, name: string): Promise<ChatFolderNode> {
    const id = crypto.randomUUID()
    await window.api.folders.create({ id, name, parentId: parentId ?? undefined })

    const node: ChatFolderNode = {
      id,
      name,
      chatIds: [],
      children: [],
    }

    if (!parentId) {
      folders.value.push(node)
    } else {
      findFolder(parentId)?.children.push(node)
    }
    return node
  }

  async function deleteFolder(id: string) {
    await window.api.folders.delete(id)
    removeNodeFromTree(id)
  }

  async function renameFolder(id: string, name: string) {
    await window.api.folders.rename(id, name)
    const folder = findFolder(id)
    if (folder) folder.name = name
  }

  async function addChatToFolder(folderId: string, chatId: string) {
    const folder = findFolder(folderId)
    if (folder && !folder.chatIds.includes(chatId)) {
      await window.api.folders.addChat(folderId, chatId)
      folder.chatIds.push(chatId)
    }
  }

  function removeChatFromFolder(folderId: string, chatId: string) {
    const folder = findFolder(folderId)
    if (folder) {
      const index = folder.chatIds.indexOf(chatId)
      if (index !== -1) folder.chatIds.splice(index, 1)
    }
  }

  function getAllPlacedChatIds(list: ChatFolderNode[] = folders.value): string[] {
    return list.reduce(
      (acc: string[], node) => acc.concat(node.chatIds || [], getAllPlacedChatIds(node.children)),
      [] as string[],
    )
  }

  async function moveFolder(folderId: string, targetParentId: string | null) {
    if (folderId === targetParentId) return
    if (targetParentId && isDescendant(folderId, targetParentId)) return

    const folderToMove = findFolder(folderId)
    if (folderToMove) {
      removeNodeFromTree(folderId)
      if (targetParentId) {
        findFolder(targetParentId)?.children.push(folderToMove)
      } else {
        folders.value.push(folderToMove)
      }
    }
  }

  async function moveChat(
    chatId: string,
    sourceFolderId: string | null,
    targetFolderId: string | null,
  ) {
    if (sourceFolderId === targetFolderId) return

    if (sourceFolderId) removeChatFromFolder(sourceFolderId, chatId)

    if (targetFolderId) {
      await addChatToFolder(targetFolderId, chatId)
    }
  }

  const state: ChatFoldersState = {
    folders,
    loaded,
    loadFolders,
    createFolder,
    deleteFolder,
    renameFolder,
    addChatToFolder,
    removeChatFromFolder,
    getAllPlacedChatIds,
    findFolder,
    moveFolder,
    moveChat,
  }

  provide(FOLDERS_KEY, state)
  return state
}
