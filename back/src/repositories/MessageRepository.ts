import { db } from '../db/db.js'
import { messages } from '../db/sqema.js'
import { and, eq, max } from 'drizzle-orm'

// Превращает сырую строку БД в плоский объект
function mapMessage(row: any) {
	if (!row) return null
	return {
		id: `${row.deviceId}-${row.mid}`,
		chatId: row.nodeId,
		senderId: row.deviceId,
		type: row.content?.type || 'text',
		text: row.content?.text || '',
		metadata: row.content?.metadata || null,
		createdAt: row.content?.createdAt || Date.now()
	}
}

// Умный парсер, который ищет только ПОСЛЕДНИЙ дефис
function parseMessageId(fullId: string) {
	const idStr = String(fullId)
	const lastDashIndex = idStr.lastIndexOf('-')

	if (lastDashIndex === -1) {
		throw new Error(`Неверный формат ID сообщения: ${fullId}`)
	}

	return {
		deviceId: idStr.substring(0, lastDashIndex),
		midNum: Number(idStr.substring(lastDashIndex + 1))
	}
}

export class MessageDbService {
	async createMessage(data: {
		chatId: string
		senderId: string
		type: string
		text: string
		metadata?: any
		createdAt: number
	}) {
		const result = await db
			.select({ maxMid: max(messages.mid) })
			.from(messages)
			.where(eq(messages.deviceId, data.senderId))

		const nextMid = (result[0]?.maxMid ?? 0) + 1

		const [newMessage] = await db
			.insert(messages)
			.values({
				mid: nextMid,
				deviceId: data.senderId,
				nodeId: data.chatId,
				content: {
					type: data.type,
					text: data.text,
					metadata: data.metadata,
					createdAt: data.createdAt
				}
			})
			.returning()

		if (!newMessage) throw new Error('Не удалось создать сообщение')

		return mapMessage(newMessage)
	}

	async deleteMessage(messageId: string) {
		const { deviceId, midNum } = parseMessageId(messageId)

		await db
			.delete(messages)
			.where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)))
	}

	async updateMessage(messageId: string, newText: string) {
		const { deviceId, midNum } = parseMessageId(messageId)

		const [currentMsgRow] = await db
			.select()
			.from(messages)
			.where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)))

		if (!currentMsgRow) throw new Error('Сообщение не найдено')

		const updatedContent = {
			...(currentMsgRow.content as object),
			text: newText
		}

		const [updatedMessage] = await db
			.update(messages)
			.set({ content: updatedContent })
			.where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)))
			.returning()

		if (!updatedMessage) throw new Error('Ошибка обновления сообщения')

		return mapMessage(updatedMessage)
	}

	async getMessagesByChatId(chatId: string, limit: number, offset: number) {
		const msgs = await db
			.select()
			.from(messages)
			.where(eq(messages.nodeId, chatId as string))
			.limit(limit)
			.offset(offset)

		return msgs.map(mapMessage)
	}

	async getMessageById(messageId: string) {
		const { deviceId, midNum } = parseMessageId(messageId)

		const [msg] = await db
			.select()
			.from(messages)
			.where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)))

		return mapMessage(msg)
	}

	async saveRawMessage(messageObj: any) {
		const { deviceId, midNum } = parseMessageId(messageObj.id)

		await db.insert(messages).values({
			mid: midNum,
			deviceId: deviceId,
			nodeId: messageObj.chatId as string,
			content: {
				type: messageObj.type,
				text: messageObj.text,
				metadata: messageObj.metadata,
				createdAt: messageObj.createdAt
			}
		})
	}

	async markAsRead(messageIds: string[]) {
		if (!messageIds || !Array.isArray(messageIds)) return

		for (const messageId of messageIds) {
			const { deviceId, midNum } = parseMessageId(messageId)

			const [currentMsgRow] = await db
				.select()
				.from(messages)
				.where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)))

			if (currentMsgRow) {
				const updatedContent = {
					...(currentMsgRow.content as object),
					status: 'read'
				}
				await db
					.update(messages)
					.set({ content: updatedContent })
					.where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)))
			}
		}
	}
}
