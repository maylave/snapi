import { ToolInputError } from './AiGateway.js'
import type { ExtensionContext } from '../index.js'

import type {
	AiChat,
	AiNote,
	AiDataProvider,
	CreateAiNote
} from './aiHandlers.js'

// ==========================================
// 1. ТИПЫ И ИНТЕРФЕЙСЫ
// ==========================================

type ChatLoader = () => Promise<AiChat[]>

interface MessageBlock {
	type: string
	text?: string
}

interface StoredMessage {
	id: string
	chatId: string
	content: unknown
	createdAt?: number
}

// ==========================================
// 2. АДАПТЕР ХРАНИЛИЩА SNAPI
// ==========================================

export class SnapiAiDataProvider implements AiDataProvider {
	private readonly chunkSize = 100
	private readonly maxScanPerChat = 1000
	private readonly maxNoteLength = 50000
	private readonly maxResults = 100

	constructor(
		private readonly messageController: ExtensionContext['messages'],
		private readonly chatLoader: ChatLoader
	) {}

	// ==========================================
	// 3. НОРМАЛИЗАЦИЯ ПАРАМЕТРОВ
	// ==========================================

	private normalizeLimit(limit: number, fallback: number = 50): number {
		if (!Number.isFinite(limit)) {
			return fallback
		}

		return Math.min(Math.max(1, Math.floor(limit)), this.maxResults)
	}

	// ==========================================
	// 4. ПРЕОБРАЗОВАНИЕ КОНТЕНТА
	// ==========================================

	private parseContent(content: unknown): unknown {
		if (typeof content !== 'string') {
			return content
		}

		try {
			return JSON.parse(content)
		} catch {
			return null
		}
	}

	private extractText(content: unknown): string {
		const parsed = this.parseContent(content)

		if (
			!parsed ||
			typeof parsed !== 'object' ||
			!('blocks' in parsed) ||
			!Array.isArray(parsed.blocks)
		) {
			return ''
		}

		return parsed.blocks

			.filter(
				(block: unknown): block is MessageBlock =>
					typeof block === 'object' &&
					block !== null &&
					'type' in block &&
					block.type === 'text' &&
					'text' in block &&
					typeof block.text === 'string'
			)

			.map(block => block.text ?? '')

			.join('\n\n')

			.trim()
	}

	// ==========================================
	// 5. ПРЕОБРАЗОВАНИЕ СООБЩЕНИЯ В ЗАМЕТКУ
	// ==========================================

	private toAiNote(message: StoredMessage | null | undefined): AiNote | null {
		// Защита от пустых сообщений

		if (!message) {
			return null
		}

		if (typeof message.id !== 'string' || typeof message.chatId !== 'string') {
			return null
		}

		const parsed = this.parseContent(message.content)
		if (!parsed || typeof parsed !== 'object' || !('blocks' in parsed) || !Array.isArray(parsed.blocks)) return null
		const attachments = parsed.blocks.flatMap(block => {
			if (!['file', 'image', 'video', 'audio'].includes(block?.type) || typeof block.fileId !== 'string') return []
			const name = block.name ?? block.alt
			return [{ fileId: block.fileId, type: block.type, name: typeof name === 'string' ? name : block.type }]
		})
		const code = parsed.blocks.find(block => block?.type === 'code' && typeof block.code === 'string')
		const text = this.extractText(parsed)
		const markdown = parsed.blocks.some(block => block?.type === 'text' && block.markdown === true)
		const content = text || code?.code || attachments.map(file => file.name).join('\n')
		if (!content) return null

		const createdAt =
			typeof parsed === 'object' &&
			parsed !== null &&
			'createdAt' in parsed &&
			typeof parsed.createdAt === 'number'
				? parsed.createdAt
				: message.createdAt

		return {
			id: message.id,
			chatId: message.chatId,
			content,
			...(!text && code ? {
				format: 'code' as const,
				language: typeof code.language === 'string' ? code.language : 'plaintext',
				fileName: typeof code.fileName === 'string' ? code.fileName : ''
			} : markdown ? { format: 'markdown' as const } : {}),
			...(attachments.length ? { attachments } : {}),

			...(typeof createdAt === 'number' ? { createdAt } : {})
		}
	}

	// ==========================================
	// 6. ПОЛУЧЕНИЕ ЧАТОВ
	// ==========================================

	async getChats(): Promise<AiChat[]> {
		const chats = await this.chatLoader()

		return chats.filter(
			chat =>
				chat !== null &&
				chat !== undefined &&
				typeof chat.id === 'string' &&
				typeof chat.name === 'string'
		)
	}

	private async noteContent(chatId: string, noteId: string) {
		const message = await this.messageController.getMessageInChat(chatId, noteId)
		if (!message || message.id !== noteId || !this.toAiNote(message)) {
			throw new ToolInputError('Заметка не найдена в указанном чате')
		}
		return this.parseContent(message.content) as { blocks: MessageBlock[] }
	}

	async editNote(chatId: string, noteId: string, text: string) {
		const content = await this.noteContent(chatId, noteId)
		let replaced = false
		const blocks = content.blocks.flatMap(block => {
			if (block?.type !== 'text' || typeof block.text !== 'string') return [block]
			if (replaced) return []
			replaced = true
			return [{ ...block, text: text.trim() }]
		})
		if (!replaced) {
			const code = blocks.find(block => block?.type === 'code')
			if (code) Object.assign(code, { code: text })
			else blocks.push({ type: 'text', text: text.trim() })
		}
		await this.messageController.editMessage(noteId, { ...content, blocks })
	}

	async deleteNote(chatId: string, noteId: string) {
		await this.noteContent(chatId, noteId)
		await this.messageController.deleteMessage(noteId, chatId)
	}

	private async assertChatExists(chatId: string): Promise<void> {
		if (typeof chatId !== 'string' || !chatId.trim()) {
			throw new Error('Некорректный ID чата')
		}

		const chats = await this.getChats()

		const exists = chats.some(chat => chat.id === chatId)

		if (!exists) {
			throw new Error('Чат не найден')
		}
	}

	// ==========================================
	// 7. ЧТЕНИЕ ЗАМЕТОК
	// ==========================================

	async getNotes(chatId: string, limit: number = 50): Promise<AiNote[]> {
		await this.assertChatExists(chatId)

		const safeLimit = this.normalizeLimit(limit, 50)

		const notes: AiNote[] = []

		let offset = 0

		while (offset < this.maxScanPerChat && notes.length < safeLimit) {
			const messages = await this.messageController.loadMessagesChunk(
				chatId,
				this.chunkSize,
				offset
			)

			if (!Array.isArray(messages)) {
				throw new Error('Некорректный формат сообщений')
			}

			if (messages.length === 0) {
				break
			}

			for (const message of messages) {
				// Исправление TS18047 и TS2345

				if (!message || message.chatId !== chatId) {
					continue
				}

				const note = this.toAiNote(message)

				if (!note) {
					continue
				}

				notes.push(note)

				if (notes.length >= safeLimit) {
					break
				}
			}

			offset += messages.length

			if (messages.length < this.chunkSize) {
				break
			}
		}

		return notes
	}

	// ==========================================
	// 8. ПОИСК ЗАМЕТОК
	// ==========================================

	async searchNotes(
		chatIds: readonly string[],
		query: string,
		limit: number = 30
	): Promise<AiNote[]> {
		if (typeof query !== 'string') {
			return []
		}

		const normalizedQuery = query.trim().toLowerCase()

		if (!normalizedQuery) {
			return []
		}

		const safeLimit = this.normalizeLimit(limit, 30)

		const results: AiNote[] = []

		const existingChats = new Set((await this.getChats()).map(chat => chat.id))

		const uniqueChatIds = new Set(chatIds)

		for (const chatId of uniqueChatIds) {
			if (!existingChats.has(chatId)) {
				continue
			}

			let offset = 0

			while (offset < this.maxScanPerChat) {
				const messages = await this.messageController.loadMessagesChunk(
					chatId,
					this.chunkSize,
					offset
				)

				if (!Array.isArray(messages)) {
					throw new Error('Некорректный формат сообщений')
				}

				if (messages.length === 0) {
					break
				}

				for (const message of messages) {
					// Исправление TS18047 и TS2345

					if (!message || message.chatId !== chatId) {
						continue
					}

					const note = this.toAiNote(message)

					if (!note) {
						continue
					}

					const matches = note.content.toLowerCase().includes(normalizedQuery)

					if (matches) {
						results.push(note)
					}

					if (results.length >= safeLimit) {
						return results
					}
				}

				offset += messages.length

				if (messages.length < this.chunkSize) {
					break
				}
			}
		}

		return results
	}

	// ==========================================
	// 9. СОЗДАНИЕ ЗАМЕТКИ
	// ==========================================

	async createNote(data: CreateAiNote): Promise<AiNote> {
		if (
			!data ||
			typeof data.chatId !== 'string' ||
			typeof data.content !== 'string'
		) {
			throw new Error('Некорректные параметры заметки')
		}

		await this.assertChatExists(data.chatId)

		const text = data.format === 'code' ? data.content : data.content.trim()

		if (!text.trim()) {
			throw new Error('Заметка не может быть пустой')
		}

		if (text.length > this.maxNoteLength) {
			throw new Error(`Заметка превышает ${this.maxNoteLength} символов`)
		}

		const createdAt = Date.now()

		const block = data.format === 'code'
			? { type: 'code', code: text, language: data.language || 'plaintext', fileName: data.fileName || '' }
			: { type: 'text', text, markdown: data.format === 'markdown' }
		const content = { createdAt, blocks: [block] }

		// Используем существующий контроллер.
		// Он отвечает за сохранение и уведомления UI.

		const message = await this.messageController.sendMessage(
			data.chatId,
			content
		)

		if (!message) {
			throw new Error('Контроллер не вернул созданное сообщение')
		}

		if (typeof message.id !== 'string' || message.chatId !== data.chatId) {
			throw new Error('Некорректный результат сохранения')
		}

		return {
			id: message.id,
			chatId: message.chatId,
			content: text,
			createdAt
		}
	}
}
