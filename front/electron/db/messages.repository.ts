import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import type { Message, MessageBlock } from '../../src/types/message'
import { getDeviceIdentity } from '../identity'
import { BlockCodec } from './blockSerializers'
import { db } from './db'
import { messageBlocks, messageLabels, messages } from './schema'

interface CreateTextMessageInput {
  chatId: string
  senderId: string
  textContent: string
}

interface CreateBlocksMessageInput {
  chatId: string
  senderId: string
  text?: string
  blocks: MessageBlock[]
}

class MessagesRepository {
  create(input: CreateTextMessageInput): Message {
    const [row] = db
      .insert(messages)
      .values({
        chatId: input.chatId,
        senderId: input.senderId,
        originDeviceId: getDeviceIdentity().id,
        textContent: input.textContent,
        createdAt: new Date(),
      })
      .returning()
      .all()

    if (!row) throw new Error('MessagesRepository.create: вставка не вернула строку')

    return {
      id: row.id,
      timestamp: row.createdAt ?? new Date(),
      text: row.textContent ?? undefined,
      labels: [],
    }
  }
  getMediaByChatId(chatId: string) {
    const rows = db
      .select({
        type: messageBlocks.type,
        fileUrl: messageBlocks.fileUrl,
        fileName: messageBlocks.fileName,
        fileSize: messageBlocks.fileSize,
        createdAt: messages.createdAt,
      })
      .from(messageBlocks)
      .innerJoin(messages, eq(messageBlocks.messageId, messages.id))
      .where(
        and(
          eq(messages.chatId, chatId),
          inArray(messageBlocks.type, ['image', 'video', 'file', 'audio']),
        ),
      )
      .orderBy(desc(messages.createdAt)) // Свежие файлы сверху
      .all()

    return rows.map((row) => ({
      type: row.type === 'image' ? 'photo' : row.type,
      src: row.fileUrl,
      label: row.fileName || 'Файл',
      size: row.fileSize,
      date: row.createdAt,
    }))
  }
  delete(id: number) {
    db.transaction((tx) => {
      tx.delete(messageLabels).where(eq(messageLabels.messageId, id)).run()
      tx.delete(messageBlocks).where(eq(messageBlocks.messageId, id)).run()
      tx.delete(messages).where(eq(messages.id, id)).run()
    })
  }

  createWithBlocks(input: CreateBlocksMessageInput): Message {
    const [row] = db
      .insert(messages)
      .values({
        chatId: input.chatId,
        senderId: input.senderId,
        originDeviceId: getDeviceIdentity().id,
        textContent: input.text ?? null,
        createdAt: new Date(),
      })
      .returning()
      .all()

    if (!row) throw new Error('MessagesRepository.createWithBlocks: вставка не вернула строку')

    if (input.blocks.length > 0) {
      db.insert(messageBlocks).values(BlockCodec.encodeMany(input.blocks, row.id)).run()
    }

    return {
      id: row.id,
      timestamp: row.createdAt ?? new Date(),
      text: row.textContent ?? undefined,
      blocks: input.blocks.length > 0 ? input.blocks : undefined,
      labels: [], // По умолчанию пусто
    }
  }

  addLabel(messageId: number, labelType: string) {
    const existing = db
      .select()
      .from(messageLabels)
      .where(and(eq(messageLabels.messageId, messageId), eq(messageLabels.labelType, labelType)))
      .all()

    if (existing.length === 0) {
      db.insert(messageLabels)
        .values({
          messageId,
          labelType,
          createdAt: new Date(),
        })
        .run()
    }
  }

  removeLabel(messageId: number, labelType: string) {
    db.delete(messageLabels)
      .where(and(eq(messageLabels.messageId, messageId), eq(messageLabels.labelType, labelType)))
      .run()
  }
  edit(id: number, textContent: string | undefined, blocks: MessageBlock[]) {
    db.transaction((tx) => {
      // 1. Обновляем текст и время редактирования
      tx.update(messages)
        .set({ textContent: textContent ?? null, updatedAt: new Date() })
        .where(eq(messages.id, id))
        .run()

      // 2. Удаляем старые блоки
      tx.delete(messageBlocks).where(eq(messageBlocks.messageId, id)).run()

      // 3. Вставляем новые, если они есть
      if (blocks && blocks.length > 0) {
        tx.insert(messageBlocks).values(BlockCodec.encodeMany(blocks, id)).run()
      }
    })
  }
  getByChatId(chatId: string): Message[] {
    const rows = db
      .select()
      .from(messages)
      .where(eq(messages.chatId, chatId))
      .orderBy(asc(messages.createdAt))
      .all()

    return rows.map((row) => {
      const blockRows = db
        .select()
        .from(messageBlocks)
        .where(eq(messageBlocks.messageId, row.id))
        .all()

      const labelRows = db
        .select()
        .from(messageLabels)
        .where(eq(messageLabels.messageId, row.id))
        .all()

      return {
        id: row.id,
        timestamp: row.createdAt ?? new Date(),
        text: row.textContent ?? undefined,
        blocks: blockRows.length > 0 ? BlockCodec.decodeMany(blockRows) : undefined,
        labels: labelRows.map((l) => l.labelType), // Превращаем массив объектов в массив строк: ['idea', 'favorite']
      }
    })
  }
}

export const messagesRepository = new MessagesRepository()
