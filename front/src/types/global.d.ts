// src/types/global.d.ts

import type { ChatFolder } from './folder'
import type { Chat, Message, MessageBlock } from './message'

export {}

interface ApiResult<T> {
  success: boolean
  data?: T
  error?: string
}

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
  syncMode?: string
  maxFileSize?: number
  syncAllChats?: boolean
  allowedChats?: string
  receiveStatus: SyncStatus
  lastSeenAt: string | null
  lastSyncAt: string | null
  createdAt: string
  updatedAt: string
}

declare global {
  interface Window {
    api: {
      // ===========================
      // Чаты
      // ===========================
      chats: {
        getAll(): Promise<Chat[]>
        getById(id: string): Promise<Chat | undefined>
        create(data: { id: string; title: string; avatar?: string }): Promise<Chat>
        delete(id: string): Promise<ApiResult<void>>
        rename(id: string, title: string): Promise<ApiResult<Chat>>
      }

      // ===========================
      // Сообщения
      // ===========================
      messages: {
        send(data: {
          chatId: string
          senderId?: string
          textContent: string
        }): Promise<ApiResult<Message>>

        createWithBlocks(data: {
          chatId: string
          senderId?: string
          text?: string
          blocks: MessageBlock[]
        }): Promise<ApiResult<Message>>

        // 🌟 ОПРЕДЕЛЕНИЕ МЕТОДА ДЛЯ РЕДАКТИРОВАНИЯ
        edit(data: {
          id: number
          textContent?: string
          blocks?: MessageBlock[]
        }): Promise<ApiResult<void>>

        get(chatId: string): Promise<ApiResult<Message[]>>

        delete(id: number): Promise<ApiResult<void>>

        toggleLabel(
          id: number,
          labelType: string,
          action: 'add' | 'remove',
        ): Promise<ApiResult<void>>

        getMedia(chatId: string): Promise<ApiResult<Message[]>>
      }

      // ===========================
      // Файлы
      // ===========================
      files: {
        save(payload: {
          chatId: string
          fileName: string
          buffer: ArrayBuffer
          senderId?: string
          fileType?: string
          fileSize?: string
          textContent?: string
        }): Promise<ApiResult<Message>>

        saveToDisk(payload: {
          chatId: string
          fileName: string
          buffer: ArrayBuffer
          fileType?: string
          fileSize?: string
        }): Promise<string | null>
        saveToDiskFromPath(payload: {
          chatId: string
          fileName: string
          sourcePath: string
          fileType?: string
          fileSize?: string
        }): Promise<string | null>
        saveFromPath(payload: {
          chatId: string
          fileName: string
          sourcePath: string
          senderId?: string
          fileType?: string
          fileSize?: string
        }): Promise<ApiResult<Message>>
      }

      // ===========================
      // Папки
      // ===========================
      folders: {
        getAll(): Promise<ChatFolder[]>
        create(data: {
          id: string
          name: string
          parentId?: string
          icon?: string
          color?: string
        }): Promise<ChatFolder>
        rename(id: string, name: string): Promise<ChatFolder | null>
        delete(id: string): Promise<ApiResult<void>>
        addChat(folderId: string, chatId: string): Promise<boolean>
        removeChat(folderId: string, chatId: string): Promise<boolean>
        toggle(id: string): Promise<ChatFolder | null>
        getChats: (
          folderId: string,
        ) => Promise<{ folderId: string; chatId: string; position: number }[]>
      }

      // ===========================
      // Синхронизация устройств
      // ===========================
      sync: {
        getIdentity(): Promise<{ id: string; name: string; type: DeviceType }>

        setIdentity(patch: {
          name?: string
          type?: DeviceType
        }): Promise<{ id: string; name: string; type: DeviceType }>

        getDevices(): Promise<SyncDevice[]>

        setSendStatus(deviceId: string, status: SyncStatus): Promise<SyncDevice>
        setReceiveStatus(deviceId: string, status: SyncStatus): Promise<SyncDevice>
        triggerNow(deviceId?: string): Promise<Record<string, number>>

        updateDevicePreferences(
          deviceId: string,
          prefs: {
            syncMode: string
            maxFileSize: number
            syncAllChats: boolean
            allowedChats: string
          },
        ): Promise<SyncDevice>

        getDevice(id: string): Promise<SyncDevice>

        onDevicesUpdated(cb: (devices: SyncDevice[]) => void): () => void
        onMessage(cb: (data: { chatId: string; message: Message }) => void): () => void
        onSyncDataUpdated(cb: () => void): () => void
        onSyncTransferStart(
          cb: (data: { deviceName: string; type: 'send' | 'receive'; fileName?: string }) => void,
        ): () => void
        onSyncTransferEnd(cb: (data: { deviceName: string; success: boolean }) => void): () => void

        onFilePrompt(
          cb: (data: {
            fileName: string
            sizeMB: number
            limitMB: number
            blockId: string
          }) => void,
        ): () => void

        respondToFilePrompt(blockId: string, decision: 'accept' | 'skip'): void
      }
    }
  }
}
