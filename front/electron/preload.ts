// electron/preload.ts
import { contextBridge, ipcRenderer } from 'electron'
import type { ChatFolderNode } from '../src/types/chatFolder'
import type { Chat, Message, MessageBlock } from '../src/types/message'

interface ApiResult<T> {
  success: boolean
  data?: T
  error?: string
}

interface FileSavePayload {
  chatId: string
  fileName: string
  buffer: ArrayBuffer
  fileType?: string
  fileSize?: string
}

interface TextMessageInput {
  chatId: string
  senderId?: string
  textContent: string
}

interface BlocksMessageInput {
  chatId: string
  senderId?: string
  text?: string
  blocks: MessageBlock[]
}

interface FilePayload {
  chatId: string
  fileName: string
  buffer: ArrayBuffer
  senderId?: string
  fileType?: string
  fileSize?: string
  textContent?: string
}

interface ChatCreateData {
  id: string
  title: string
  avatar?: string
}

interface FolderCreateData {
  id: string
  name: string
  parentId?: string
  icon?: string
  color?: string
}
interface FolderChatLink {
  folderId: string
  chatId: string
  position: number
}

// === НОВЫЙ ИНТЕРФЕЙС ДЛЯ БОЛЬШИХ ФАЙЛОВ ===
interface FileSaveFromPathPayload {
  chatId: string
  fileName: string
  sourcePath: string
  senderId?: string
  fileType?: string
  fileSize?: string
}

// --- Sync-типы (совпадают с main/db/schema.ts) ---
type DeviceType = 'phone' | 'pc' | 'laptop' | 'tablet' | 'other'
type SyncStatus = 'pending' | 'allowed' | 'blocked'

interface SyncDevice {
  id: string
  name: string
  ipAddress: string
  httpPort: number
  type: DeviceType
  userId: string
  sendStatus: SyncStatus
  receiveStatus: SyncStatus
  lastSeenAt: string | null
  lastSyncAt: string | null
  createdAt: string
  updatedAt: string
}

interface DeviceIdentity {
  id: string
  name: string
  type: DeviceType
}

const api = {
  chats: {
    getAll: (): Promise<Chat[]> => ipcRenderer.invoke('chats:get-all'),
    getById: (id: string): Promise<Chat | undefined> => ipcRenderer.invoke('chats:get-by-id', id),
    create: (data: ChatCreateData): Promise<Chat> => ipcRenderer.invoke('chats:create', data),
    delete: (id: string): Promise<ApiResult<void>> => ipcRenderer.invoke('chats:delete', id),
    rename: (id: string, title: string): Promise<ApiResult<Chat>> =>
      ipcRenderer.invoke('chats:rename', id, title),
  },

  messages: {
    send: (data: TextMessageInput): Promise<ApiResult<Message>> =>
      ipcRenderer.invoke('message:create', data),

    createWithBlocks: (data: BlocksMessageInput): Promise<ApiResult<Message>> =>
      ipcRenderer.invoke('message:create-with-blocks', data),

    get: (chatId: string): Promise<ApiResult<Message[]>> =>
      ipcRenderer.invoke('message:get', chatId),

    delete: (id: number): Promise<ApiResult<void>> => ipcRenderer.invoke('message:delete', id),

    toggleLabel: (id: number, labelType: string, action: 'add' | 'remove') =>
      ipcRenderer.invoke('messages:toggleLabel', id, labelType, action),

    getMedia: (chatId: string): Promise<ApiResult<Message[]>> =>
      ipcRenderer.invoke('messages:getMedia', chatId),
    edit: (data: {
      id: number
      textContent?: string
      blocks?: MessageBlock[]
    }): Promise<ApiResult<void>> => ipcRenderer.invoke('message:edit', data),
  },

  folders: {
    getAll: (): Promise<ChatFolderNode[]> => ipcRenderer.invoke('folders:get-all'),
    create: (data: FolderCreateData): Promise<ChatFolderNode> =>
      ipcRenderer.invoke('folders:create', data),
    rename: (id: string, name: string) => ipcRenderer.invoke('folders:rename', id, name),
    delete: (id: string) => ipcRenderer.invoke('folders:delete', id),
    addChat: (folderId: string, chatId: string) =>
      ipcRenderer.invoke('folders:add-chat', folderId, chatId),
    removeChat: (folderId: string, chatId: string) =>
      ipcRenderer.invoke('folders:remove-chat', folderId, chatId),
    toggle: (id: string) => ipcRenderer.invoke('folders:toggle', id),
    getChats: (folderId: string): Promise<FolderChatLink[]> =>
      ipcRenderer.invoke('folders:get-chats', folderId),
  },

  files: {
    save: (payload: FilePayload): Promise<ApiResult<Message>> =>
      ipcRenderer.invoke('file:save', payload),

    saveToDisk: (payload: FileSavePayload): Promise<string | null> =>
      ipcRenderer.invoke('file:save-to-disk', payload),

    // === НОВЫЙ МЕТОД: Передача больших файлов по пути ===
    saveFromPath: (payload: FileSaveFromPathPayload): Promise<ApiResult<Message>> =>
      ipcRenderer.invoke('file:save-from-path', payload),
  },

  sync: {
    getIdentity: (): Promise<DeviceIdentity> => ipcRenderer.invoke('sync:get-identity'),
    setIdentity: (patch: { name?: string; type?: DeviceType }): Promise<DeviceIdentity> =>
      ipcRenderer.invoke('sync:set-identity', patch),
    getDevices: (): Promise<SyncDevice[]> => ipcRenderer.invoke('sync:get-devices'),
    setSendStatus: (deviceId: string, status: SyncStatus): Promise<SyncDevice> =>
      ipcRenderer.invoke('sync:set-send-status', deviceId, status),
    setReceiveStatus: (deviceId: string, status: SyncStatus): Promise<SyncDevice> =>
      ipcRenderer.invoke('sync:set-receive-status', deviceId, status),
    triggerNow: (deviceId?: string): Promise<Record<string, number>> =>
      ipcRenderer.invoke('sync:trigger', deviceId),
    updateDevicePreferences: (
      deviceId: string,
      prefs: {
        syncMode: string
        maxFileSize: number
        syncAllChats: boolean
        allowedChats: string
      },
    ): Promise<SyncDevice> => ipcRenderer.invoke('sync:update-preferences', deviceId, prefs),
    // Push-события из main-процесса (см. sync/syncManager.ts)
    onDevicesUpdated: (cb: (devices: SyncDevice[]) => void) => {
      const listener = (_: unknown, devices: SyncDevice[]) => cb(devices)
      ipcRenderer.on('sync:devices', listener)
      return () => ipcRenderer.removeListener('sync:devices', listener)
    },
    getDevice: (id: string): Promise<SyncDevice | null> =>
      ipcRenderer.invoke('sync:get-device', id),
    onFilePrompt: (
      cb: (data: { fileName: string; sizeMB: number; limitMB: number; blockId: string }) => void,
    ) => {
      const listener = (_: unknown, data: any) => cb(data)
      ipcRenderer.on('sync:file-prompt', listener)
      return () => ipcRenderer.removeListener('sync:file-prompt', listener)
    },

    // 2. Отправляем ответ пользователя обратно на бэкенд
    respondToFilePrompt: (blockId: string, decision: 'accept' | 'skip') => {
      ipcRenderer.send(`sync:file-response:${blockId}`, decision)
    },
    onMessage: (cb: (data: { chatId: string; message: Message }) => void) => {
      const listener = (_: unknown, data: { chatId: string; message: Message }) => cb(data)
      ipcRenderer.on('sync:message', listener)
      return () => ipcRenderer.removeListener('sync:message', listener)
    },

    onSyncDataUpdated: (cb: () => void) => {
      const listener = () => cb()
      ipcRenderer.on('sync:new-data', listener)
      return () => ipcRenderer.removeListener('sync:new-data', listener)
    },
    onSyncTransferStart: (
      cb: (data: { deviceName: string; type: 'send' | 'receive'; fileName?: string }) => void,
    ) => {
      const listener = (_: unknown, data: any) => cb(data)
      ipcRenderer.on('sync:transfer-start', listener)
      return () => ipcRenderer.removeListener('sync:transfer-start', listener)
    },

    onSyncTransferEnd: (cb: (data: { deviceName: string; success: boolean }) => void) => {
      const listener = (_: unknown, data: any) => cb(data)
      ipcRenderer.on('sync:transfer-end', listener)
      return () => ipcRenderer.removeListener('sync:transfer-end', listener)
    },
  },
}

contextBridge.exposeInMainWorld('api', api)

export type ElectronAPI = typeof api
