import { app, BrowserWindow, ipcMain, net, protocol } from 'electron'
import fs from 'fs/promises'
import path from 'path'
import { pathToFileURL } from 'url'
import type { MessageBlock } from '../src/types/message'
import { chatsRepository } from './db/chats.repository'
import { runMigrations } from './db/db'
import { devicesRepository } from './db/devices.repository'
import { foldersRepository } from './db/folders.repository'
import { messagesRepository } from './db/messages.repository'
import { updateDeviceIdentity } from './identity'
import { startSyncManager, syncNow } from './sync/syncManager'
import { broadcastDataChanged } from './sync/syncServer' // <-- ДОБАВЛЕНО

function broadcastToAllWindows(channel: string, payload: unknown) {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(channel, payload)
  }
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app', // Для загрузки самого UI приложения
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
    },
  },
  {
    scheme: 'app-file',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
    },
  },
])

function createWindow() {
  const win = new BrowserWindow({
    width: 1900,
    height: 1080,
    autoHideMenuBar: true, // Скрывает стандартное меню (File, Edit и т.д.)
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, '../preload/index.cjs'),
      sandbox: false,
    },
    // Рекомендуется использовать .ico для Windows
    icon: path.join(__dirname, '../assets/icon.ico'),
  })

  // Полностью удаляет меню, если autoHideMenuBar недостаточно
  win.removeMenu()

  if (process.env.NODE_ENV === 'development') {
    win.loadURL('http://localhost:5173')
    win.webContents.openDevTools({ mode: 'detach' })
  } else {
    const file = path.join(__dirname, '../renderer/index.html')
    win.loadFile(file)
  }
}

app.whenReady().then(async () => {
  // 1. Инициализация БД
  try {
    await runMigrations()
  } catch (error) {
    console.error('[MAIN] Ошибка миграций БД:', error)
  }

  // 2. Обработчик протокола 'app' (для UI)
  protocol.handle('app', (request) => {
    const url = new URL(request.url)
    const filePath = path.join(__dirname, url.pathname)
    return net.fetch(pathToFileURL(filePath).toString())
  })

  // 3. Обработчик протокола 'app-file' (для файлов чата)
  protocol.handle('app-file', (request) => {
    try {
      const url = new URL(request.url)
      const driveLetter = url.hostname.toUpperCase()
      const rest = decodeURIComponent(url.pathname)
      const filePath = `${driveLetter}:${rest.replace(/\//g, path.sep)}`
      return net.fetch(pathToFileURL(filePath).toString())
    } catch (error) {
      console.error('[MAIN] Ошибка обработки app-file:', error)
      return new Response(null, { status: 404 })
    }
  })

  // 4. Создаем окно и запускаем синхронизацию
  createWindow()
  startSyncManager(broadcastToAllWindows)
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// ==========================================
// IPC HANDLERS (ОБРАБОТЧИКИ СОБЫТИЙ)
// ==========================================

// --- ЧАТЫ ---
ipcMain.handle('chats:get-all', () => {
  try {
    return chatsRepository.getAll()
  } catch (error) {
    console.error('[IPC] Error getting chats:', error)
    return []
  }
})

ipcMain.handle('chats:delete', (_, id: string) => {
  try {
    chatsRepository.delete(id) // Просто вызываем удаление

    broadcastDataChanged() // Раз код дошел сюда, значит удаление успешно
    return { success: true }
  } catch (error) {
    console.error('[IPC] Error deleting chat:', error)
    return { success: false, error: String(error) }
  }
})

ipcMain.handle('sync:update-preferences', async (_, deviceId: string, prefs) => {
  try {
    devicesRepository.updatePreferences(deviceId, prefs)
    return devicesRepository.getById(deviceId)
  } catch (error) {
    console.error('Ошибка сохранения настроек устройства:', error)
    return null
  }
})

ipcMain.handle('sync:get-device', async (_, deviceId: string) => {
  try {
    return devicesRepository.getById(deviceId) || null
  } catch (error) {
    console.error('Ошибка получения устройства:', error)
    return null
  }
})

ipcMain.handle('chats:get-by-id', (_, id: string) => {
  try {
    return chatsRepository.getById(id)
  } catch (error) {
    console.error('[IPC] Error getting chat by id:', error)
    return undefined
  }
})

ipcMain.handle('chats:create', (_, data: { id: string; title: string; avatar?: string }) => {
  try {
    const chat = chatsRepository.create(data)
    broadcastDataChanged() // <-- ДОБАВЛЕНО
    return chat
  } catch (error) {
    console.error('[IPC] Error creating chat:', error)
    throw error
  }
})

ipcMain.handle('chats:rename', (_, id: string, title: string) => {
  try {
    const chat = chatsRepository.rename(id, title)
    broadcastDataChanged() // <-- ДОБАВЛЕНО
    return { success: true, data: chat }
  } catch (error) {
    console.error('[IPC] Error renaming chat:', error)
    return { success: false, error: String(error) }
  }
})

// --- СООБЩЕНИЯ ---
ipcMain.handle(
  'message:create',
  async (_, data: { chatId: string; senderId: string; textContent: string }) => {
    try {
      const message = messagesRepository.create(data)
      broadcastDataChanged() // <-- ДОБАВЛЕНО
      return { success: true, data: message }
    } catch (error) {
      console.error('[IPC] Error creating message:', error)
      return { success: false, error: String(error) }
    }
  },
)

ipcMain.handle(
  'message:create-with-blocks',
  async (_, data: { chatId: string; senderId: string; text?: string; blocks: MessageBlock[] }) => {
    try {
      const message = messagesRepository.createWithBlocks(data)
      broadcastDataChanged() // <-- ДОБАВЛЕНО
      return { success: true, data: message }
    } catch (error) {
      console.error('[IPC] Error creating message with blocks:', error)
      return { success: false, error: String(error) }
    }
  },
)

ipcMain.handle('message:get', async (_, chatId: string) => {
  try {
    const messages = messagesRepository.getByChatId(chatId)

    const enriched = await Promise.all(
      messages.map(async (msg) => {
        if (!msg.blocks) return msg

        const updatedBlocks = await Promise.all(
          msg.blocks.map(async (block) => {
            if (block.type !== 'code' || block.textContent || !block.fileUrl) return block

            try {
              const rawPath = block.fileUrl.replace('app-file:///', '')
              const filePath = decodeURIComponent(rawPath).replace(/\//g, path.sep)
              const content = await fs.readFile(filePath, 'utf-8')
              return { ...block, textContent: content }
            } catch (e) {
              console.warn(`[IPC] Не удалось прочитать файл ${block.fileName}:`, e)
              return block
            }
          }),
        )

        return { ...msg, blocks: updatedBlocks }
      }),
    )

    return { success: true, data: enriched }
  } catch (error) {
    console.error('[IPC] Error fetching messages:', error)
    return { success: false, error: String(error) }
  }
})

ipcMain.handle('message:delete', async (_, messageId: number) => {
  try {
    messagesRepository.delete(messageId)
    broadcastDataChanged() // <-- ДОБАВЛЕНО
    return { success: true }
  } catch (error) {
    console.error('[IPC] Error deleting message:', error)
    return { success: false, error: String(error) }
  }
})

ipcMain.handle(
  'messages:toggleLabel',
  async (_, messageId: number, labelType: string, action: 'add' | 'remove') => {
    if (action === 'add') messagesRepository.addLabel(messageId, labelType)
    else messagesRepository.removeLabel(messageId, labelType)

    broadcastDataChanged() // <-- ДОБАВЛЕНО
    return { success: true }
  },
)

ipcMain.handle('messages:getMedia', async (_, chatId: string) => {
  try {
    const media = messagesRepository.getMediaByChatId(chatId)
    return { success: true, data: media }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})

// --- ПАПКИ ---
ipcMain.handle('folders:get-all', () => foldersRepository.getAll())
ipcMain.handle('folders:create', (_, data) => {
  const result = foldersRepository.create(data)
  broadcastDataChanged() // <-- ДОБАВЛЕНО
  return result
})
ipcMain.handle('folders:rename', (_, id, name) => {
  const result = foldersRepository.rename(id, name)
  broadcastDataChanged() // <-- ДОБАВЛЕНО
  return result
})
ipcMain.handle('folders:delete', (_, id) => {
  const result = foldersRepository.delete(id)
  broadcastDataChanged() // <-- ДОБАВЛЕНО
  return result
})
ipcMain.handle('folders:add-chat', (_, folderId, chatId) => {
  const result = foldersRepository.addChat(folderId, chatId)
  broadcastDataChanged() // <-- ДОБАВЛЕНО
  return result
})
ipcMain.handle('folders:remove-chat', (_, folderId, chatId) => {
  const result = foldersRepository.removeChat(folderId, chatId)
  broadcastDataChanged() // <-- ДОБАВЛЕНО
  return result
})
ipcMain.handle('folders:toggle', (_, id) => foldersRepository.toggleExpanded(id))
ipcMain.handle('folders:get-chats', (_, folderId: string) => foldersRepository.getChats(folderId))

// --- СИНХРОНИЗАЦИЯ ---
ipcMain.handle('sync:set-identity', (_, patch: { name?: string; type?: string }) => {
  return updateDeviceIdentity(patch as any)
})
ipcMain.handle('sync:get-devices', () => devicesRepository.getAll())
ipcMain.handle(
  'sync:set-send-status',
  (_, deviceId: string, status: 'pending' | 'allowed' | 'blocked') => {
    devicesRepository.setSendStatus(deviceId, status)
    return devicesRepository.getById(deviceId)
  },
)
ipcMain.handle(
  'sync:set-receive-status',
  (_, deviceId: string, status: 'pending' | 'allowed' | 'blocked') => {
    devicesRepository.setReceiveStatus(deviceId, status)
    return devicesRepository.getById(deviceId)
  },
)
ipcMain.handle('sync:trigger', async (_, deviceId?: string) => {
  return syncNow(deviceId)
})

// --- РАБОТА С ФАЙЛАМИ ---

ipcMain.handle(
  'file:save-to-disk',
  async (
    _,
    payload: {
      chatId: string
      fileName: string
      buffer: ArrayBuffer
      fileType?: string
      fileSize?: string
    },
  ) => {
    try {
      const uploadsDir = path.join(app.getPath('userData'), 'uploads', String(payload.chatId))
      await fs.mkdir(uploadsDir, { recursive: true })

      const safeName = `${Date.now()}_${payload.fileName.replace(/[^a-zA-Z0-9.-]/g, '_')}`
      const filePath = path.join(uploadsDir, safeName)

      await fs.writeFile(filePath, Buffer.from(payload.buffer))
      return `app-file:///${filePath.replace(/\\/g, '/')}`
    } catch (error) {
      console.error('[IPC] Error saving file:', error)
      return null
    }
  },
)

ipcMain.handle(
  'file:save',
  async (
    _,
    payload: {
      chatId: string
      fileName: string
      buffer: ArrayBuffer
      senderId?: string
      fileType?: string
      fileSize?: string
      textContent?: string
    },
  ) => {
    try {
      const uploadsDir = path.join(app.getPath('userData'), 'uploads', String(payload.chatId))
      await fs.mkdir(uploadsDir, { recursive: true })

      const safeName = `${Date.now()}_${payload.fileName.replace(/[^a-zA-Z0-9.-]/g, '_')}`
      const filePath = path.join(uploadsDir, safeName)

      await fs.writeFile(filePath, Buffer.from(payload.buffer))

      const fileUrl = `app-file:///${filePath.replace(/\\/g, '/')}`

      const block: MessageBlock =
        payload.textContent !== undefined
          ? {
              id: crypto.randomUUID(),
              type: 'code',
              fileName: payload.fileName,
              fileUrl,
              fileSize: payload.fileSize,
              textContent: payload.textContent,
            }
          : payload.fileType === 'audio'
            ? {
                id: crypto.randomUUID(),
                type: 'audio',
                fileUrl,
                fileName: payload.fileName,
                fileSize: payload.fileSize,
              }
            : {
                id: crypto.randomUUID(),
                type: 'file',
                fileName: payload.fileName,
                fileUrl,
                fileSize: payload.fileSize,
                fileKind:
                  (payload.fileType as MessageBlock extends { fileKind: infer K } ? K : never) ??
                  'other',
              }

      const message = messagesRepository.createWithBlocks({
        chatId: payload.chatId,
        senderId: payload.senderId ?? 'current-user-id',
        blocks: [block],
      })

      broadcastDataChanged() // <-- ДОБАВЛЕНО
      return { success: true, data: message }
    } catch (error) {
      console.error('[IPC] Error saving file:', error)
      return { success: false, error: String(error) }
    }
  },
)
ipcMain.handle(
  'message:edit',
  async (_, data: { id: number; textContent?: string; blocks?: MessageBlock[] }) => {
    try {
      messagesRepository.edit(data.id, data.textContent, data.blocks || [])
      broadcastDataChanged()
      return { success: true }
    } catch (error) {
      console.error('[IPC] Error editing message:', error)
      return { success: false, error: String(error) }
    }
  },
)
ipcMain.handle(
  'files:save-from-path',
  async (
    _,
    payload: {
      chatId: string
      fileName: string
      sourcePath: string
      fileType?: string
      fileSize?: string
    },
  ) => {
    try {
      const uploadsDir = path.join(app.getPath('userData'), 'uploads', String(payload.chatId))
      await fs.mkdir(uploadsDir, { recursive: true })

      const safeName = `${Date.now()}_${payload.fileName.replace(/[^a-zA-Z0-9.-]/g, '_')}`
      const destPath = path.join(uploadsDir, safeName)

      await fs.copyFile(payload.sourcePath, destPath)

      return `app-file:///${destPath.replace(/\\/g, '/')}`
    } catch (error) {
      console.error('[IPC] Error copying file from path:', error)
      return null
    }
  },
)
