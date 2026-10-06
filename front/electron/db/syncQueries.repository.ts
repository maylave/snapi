import { eq, inArray } from 'drizzle-orm'
import path from 'path'
import type { MessageBlock } from '../../src/types/message'
import { BlockCodec } from './blockSerializers'
import { db } from './db'
import { devicesRepository } from './devices.repository'
import { chatFolders, chats, folderChats, messageBlocks, messages } from './schema'

export interface FullSyncMessage {
  uid: string
  chatId: string
  chatTitle: string
  senderId: string
  originDeviceId: string | null
  textContent: string | null
  createdAt: number
  updatedAt: number // 🌟 Обязательное поле для отслеживания редактирования
  blocks: MessageBlock[]
}

export interface SyncFolderPayload {
  folders: (typeof chatFolders.$inferSelect)[]
  folderChats: (typeof folderChats.$inferSelect)[]
}

export function fileUrlToPath(fileUrl: string): string {
  const raw = fileUrl.replace('app-file:///', '')
  return decodeURIComponent(raw).split('/').join(path.sep)
}

class SyncQueriesRepository {
  // ==========================================
  // 1. СВЕРКА СОСТОЯНИЙ (State Reconciliation)
  // ==========================================

  // Возвращает массив [ { uid, updatedAt } ] для сверки с клиентом
  getState(requesterId?: string): { uid: string; updatedAt: number }[] {
    const prefs = requesterId ? devicesRepository.getById(requesterId) : null
    let allowedChatIds: string[] | null = null

    if (prefs && !prefs.syncAllChats) {
      allowedChatIds = (prefs.allowedChats || '').split(',').filter(Boolean)
    }

    let query = db
      .select({
        uid: messages.uid,
        updatedAt: messages.updatedAt,
        createdAt: messages.createdAt,
      })
      .from(messages)

    if (allowedChatIds !== null && allowedChatIds.length > 0) {
      // @ts-ignore
      query = query.where(inArray(messages.chatId, allowedChatIds))
    } else if (allowedChatIds !== null && allowedChatIds.length === 0) {
      return []
    }

    return query.all().map((r) => ({
      uid: r.uid,
      // Если updatedAt нет (для обратной совместимости), берем createdAt
      updatedAt: r.updatedAt?.getTime() ?? r.createdAt?.getTime() ?? 0,
    }))
  }

  // Массовое удаление локальных сообщений, которых больше нет на сервере
  deleteUids(uids: string[]) {
    if (!uids.length) return
    db.transaction((tx) => {
      for (const uid of uids) {
        tx.delete(messages).where(eq(messages.uid, uid)).run()
      }
    })
  }

  // ==========================================
  // 2. РАБОТА С СООБЩЕНИЯМИ И БЛОКАМИ
  // ==========================================

  // Получить полное сообщение со всеми блоками по UID
  getFullByUid(uid: string, requesterId?: string): FullSyncMessage | null {
    const prefs = requesterId ? devicesRepository.getById(requesterId) : null
    let allowedChatIds: string[] | null = null

    if (prefs && !prefs.syncAllChats) {
      allowedChatIds = (prefs.allowedChats || '').split(',').filter(Boolean)
    }

    const row = db.select().from(messages).where(eq(messages.uid, uid)).get()
    if (!row) return null

    if (allowedChatIds !== null && !allowedChatIds.includes(row.chatId)) {
      return null
    }

    const chat = db.select().from(chats).where(eq(chats.id, row.chatId)).get()
    const blockRows = db
      .select()
      .from(messageBlocks)
      .where(eq(messageBlocks.messageId, row.id))
      .all()

    return {
      uid: row.uid,
      chatId: row.chatId,
      chatTitle: chat?.title ?? row.chatId,
      senderId: row.senderId,
      originDeviceId: row.originDeviceId,
      textContent: row.textContent,
      createdAt: row.createdAt?.getTime() ?? Date.now(),
      updatedAt: row.updatedAt?.getTime() ?? row.createdAt?.getTime() ?? Date.now(),
      blocks: BlockCodec.decodeMany(blockRows),
    }
  }

  // Получить физический путь к файлу для отдачи по сети
  getBlockFilePath(uid: string, blockId: string, requesterId?: string): string | null {
    const prefs = requesterId ? devicesRepository.getById(requesterId) : null
    let allowedChatIds: string[] | null = null

    if (prefs && !prefs.syncAllChats) {
      allowedChatIds = (prefs.allowedChats || '').split(',').filter(Boolean)
    }

    const row = db.select().from(messages).where(eq(messages.uid, uid)).get()
    if (!row) return null

    if (allowedChatIds !== null && !allowedChatIds.includes(row.chatId)) {
      return null
    }

    const block = db
      .select()
      .from(messageBlocks)
      .where(eq(messageBlocks.messageId, row.id))
      .all()
      .find((b) => b.id === blockId)

    if (!block?.fileUrl) return null

    return fileUrlToPath(block.fileUrl)
  }

  // Умное добавление или обновление сообщения (Upsert)
  upsertIncoming(payload: FullSyncMessage) {
    db.transaction((tx) => {
      // 1. Создаем чат, если его нет
      const chat = tx.select().from(chats).where(eq(chats.id, payload.chatId)).get()
      if (!chat) {
        tx.insert(chats).values({ id: payload.chatId, title: payload.chatTitle }).run()
      }

      const existing = tx.select().from(messages).where(eq(messages.uid, payload.uid)).get()
      let msgId: number

      if (existing) {
        // 2А. ОБНОВЛЕНИЕ: Сообщение уже есть (было отредактировано)
        tx.update(messages)
          .set({
            textContent: payload.textContent,
            updatedAt: new Date(payload.updatedAt || payload.createdAt),
          })
          .where(eq(messages.id, existing.id))
          .run()

        msgId = existing.id

        // Удаляем старые блоки, чтобы записать новые (если они изменились)
        tx.delete(messageBlocks).where(eq(messageBlocks.messageId, msgId)).run()
      } else {
        // 2Б. СОЗДАНИЕ: Новое сообщение
        const [row] = tx
          .insert(messages)
          .values({
            uid: payload.uid,
            chatId: payload.chatId,
            senderId: payload.senderId,
            originDeviceId: payload.originDeviceId,
            textContent: payload.textContent,
            createdAt: new Date(payload.createdAt),
            updatedAt: new Date(payload.updatedAt || payload.createdAt),
          })
          .returning()
          .all()

        msgId = row.id
      }

      // 3. Записываем блоки
      if (payload.blocks?.length) {
        tx.insert(messageBlocks).values(BlockCodec.encodeMany(payload.blocks, msgId)).run()
      }
    })
  }

  // ==========================================
  // 3. СИНХРОНИЗАЦИЯ СТРУКТУРЫ ПАПОК
  // ==========================================

  // Экспорт структуры папок для отдачи соседу
  exportFolders(requesterId?: string): SyncFolderPayload {
    const folders = db.select().from(chatFolders).all()
    const links = db.select().from(folderChats).all()
    return { folders, folderChats: links }
  }

  // Безопасный импорт структуры папок (Upsert)
  importFolders(payload: SyncFolderPayload) {
    if (!payload.folders || !payload.folderChats) return

    db.transaction((tx) => {
      // 1. Обновляем или добавляем папки
      for (const f of payload.folders) {
        tx.insert(chatFolders)
          .values(f)
          .onConflictDoUpdate({
            target: chatFolders.id,
            set: {
              name: f.name,
              parentId: f.parentId,
              icon: f.icon,
              color: f.color,
              expanded: f.expanded,
              position: f.position,
            },
          })
          .run()
      }

      // 2. Добавляем связи чатов с папками (игнорируем дубликаты)
      for (const fc of payload.folderChats) {
        tx.insert(folderChats)
          .values(fc)
          .onConflictDoNothing({
            target: [folderChats.folderId, folderChats.chatId],
          })
          .run()
      }
    })
  }
}

export const syncQueriesRepository = new SyncQueriesRepository()
