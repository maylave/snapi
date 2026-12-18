import { appServer } from '../AppServer.js'

import type { AiToolOptions } from './types.js'

import type { AiHandler } from './AiGateway.js'

// ==========================================
// 1. ИНТЕРФЕЙСЫ ДАННЫХ
// ==========================================

export interface AiChat {
	id: string
	name: string
}

export interface AiNote {
	id: string
	chatId: string
	content: string
	createdAt?: number
}

export interface CreateAiNote {
	chatId: string
	content: string
}

// ==========================================
// 2. ИНТЕРФЕЙС ДОСТУПА К ХРАНИЛИЩУ
// ==========================================

export interface AiDataProvider {
	getChats(): Promise<AiChat[]>

	getNotes(chatId: string, limit: number): Promise<AiNote[]>

	searchNotes(
		chatIds: readonly string[],
		query: string,
		limit: number
	): Promise<AiNote[]>

	createNote(data: CreateAiNote): Promise<AiNote>
}

// ==========================================
// 3. РЕГИСТРАЦИЯ AI ИНСТРУМЕНТОВ
// ==========================================

export function registerAiHandlers(provider: AiDataProvider): void {
	const gateway = appServer.aiGateway

	const registry = appServer.aiTools

	const register = (
		action: string,
		options: AiToolOptions,
		handler: AiHandler
	): void => {
		registry.register(action, options)

		try {
			gateway.registerHandler(action, handler)
		} catch (error) {
			registry.remove(action)

			gateway.unregisterHandler(action)

			throw error
		}
	}

	// ========================================
	// 4. SYSTEM: PING
	// ========================================

	register(
		'system:ping',

		{
			enabled: true,

			description: 'Проверяет доступность приложения Snapi',

			permission: 'plugins.system.ping',

			inputSchema: {
				type: 'object',
				properties: {},
				additionalProperties: false
			}
		},

		async () => {
			return {
				app: 'Snapi',

				status: 'online',

				protocolVersion: 1,

				timestamp: Date.now()
			}
		}
	)

	// ========================================
	// 5. CHAT: LIST
	// ========================================

	register(
		'chat:list',

		{
			enabled: true,

			description: 'Получает список чатов Snapi, доступных агенту',

			permission: 'chats.read',

			inputSchema: {
				type: 'object',
				properties: {},
				additionalProperties: false
			}
		},

		async (_, context) => {
			const chats = await provider.getChats()

			return chats

				.filter(chat => context.canAccessChat(chat.id))

				.map(chat => ({
					id: chat.id,
					name: chat.name
				}))
		}
	)

	// ========================================
	// 6. NOTES: LIST
	// ========================================

	register(
		'notes:list',

		{
			enabled: true,

			description: 'Читает заметки из выбранного чата',

			permission: 'notes.read',

			inputSchema: {
				type: 'object',

				properties: {
					chatId: {
						type: 'string',
						minLength: 1,
						maxLength: 200,
						description: 'Идентификатор чата'
					},

					limit: {
						type: 'integer',
						minimum: 1,
						maximum: 100,
						description: 'Количество заметок'
					}
				},

				required: ['chatId'],

				additionalProperties: false
			}
		},

		async (data, context) => {
			context.assertChatAccess(data.chatId)

			const limit = data.limit ?? 50

			const notes = await provider.getNotes(data.chatId, limit)

			return notes

				.filter(
					note =>
						note.chatId === data.chatId && context.canAccessChat(note.chatId)
				)

				.slice(0, limit)

				.map(note => ({
					id: note.id,
					chatId: note.chatId,
					content: note.content,
					createdAt: note.createdAt
				}))
		}
	)

	// ========================================
	// 7. NOTES: SEARCH
	// ========================================

	register(
		'notes:search',

		{
			enabled: true,

			description: 'Ищет информацию в разрешённых заметках Snapi',

			permission: 'notes.read',

			inputSchema: {
				type: 'object',

				properties: {
					query: {
						type: 'string',
						minLength: 1,
						maxLength: 500,
						description: 'Поисковый запрос'
					},

					chatId: {
						type: 'string',
						minLength: 1,
						maxLength: 200,
						description: 'Необязательный ID чата'
					},

					limit: {
						type: 'integer',
						minimum: 1,
						maximum: 100
					}
				},

				required: ['query'],

				additionalProperties: false
			}
		},

		async (data, context) => {
			const query = data.query.trim()

			if (!query) {
				throw new Error('Пустой поисковый запрос')
			}

			const chatIds: string[] = data.chatId
				? [data.chatId]
				: [...context.allowedChatIds]

			const allowedChatIds = chatIds.filter(chatId =>
				context.canAccessChat(chatId)
			)

			if (!allowedChatIds.length) {
				return []
			}

			const limit = data.limit ?? 30

			const notes = await provider.searchNotes(allowedChatIds, query, limit)

			return notes

				.filter(
					note =>
						allowedChatIds.includes(note.chatId) &&
						context.canAccessChat(note.chatId)
				)

				.slice(0, limit)

				.map(note => ({
					id: note.id,
					chatId: note.chatId,
					content: note.content,
					createdAt: note.createdAt
				}))
		}
	)

	// ========================================
	// 8. NOTES: CREATE
	// ========================================

	register(
		'notes:create',

		{
			enabled: true,

			description: 'Создаёт текстовую заметку в выбранном чате Snapi',

			permission: 'notes.create',

			inputSchema: {
				type: 'object',

				properties: {
					chatId: {
						type: 'string',
						minLength: 1,
						maxLength: 200,
						description: 'Идентификатор чата'
					},

					content: {
						type: 'string',
						minLength: 1,
						maxLength: 50000,
						description: 'Содержимое заметки'
					}
				},

				required: ['chatId', 'content'],

				additionalProperties: false
			}
		},

		async (data, context) => {
			context.assertChatAccess(data.chatId)

			const content = data.content.trim()

			if (!content) {
				throw new Error('Заметка не может быть пустой')
			}

			// Создание заметки через хранилище

			const note = await provider.createNote({
				chatId: data.chatId,

				content
			})

			// Проверка результата

			if (note.chatId !== data.chatId) {
				throw new Error('Некорректный результат создания заметки')
			}

			context.assertChatAccess(note.chatId)

			// Уведомление об операции ИИ

			appServer.notifyAiAction(context.agent.id, 'notes:create', 'success')

			return {
				success: true,

				noteId: note.id,

				chatId: note.chatId,

				content: note.content
			}
		}
	)

	console.log('[AI] Snapi tools registered successfully')
}
