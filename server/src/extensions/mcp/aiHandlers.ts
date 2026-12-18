import { fileSchema, type SendFile } from './files.js'
import type { ExtensionContext } from '../index.js'
import { registerMutations } from './mutations.js'
import type { AiToolRegistry } from './AiToolRegistry.js'

import type { AiToolOptions } from './types.js'

import type { AiHandler, AiGateway } from './AiGateway.js'

// ==========================================
// 1. ИНТЕРФЕЙСЫ ДАННЫХ
// ==========================================

export interface AiChat {
	parentId: string | null
	id: string
	name: string
}

export interface AiNote {
	format?: 'markdown' | 'code'
	language?: string
	fileName?: string
	attachments?: { fileId: string; type: string; name: string }[]
	id: string
	chatId: string
	content: string
	createdAt?: number
}

export interface CreateAiNote {
	format?: 'text' | 'markdown' | 'code'
	language?: string
	fileName?: string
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
	editNote(chatId: string, noteId: string, content: string): Promise<void>
	deleteNote(chatId: string, noteId: string): Promise<void>
}

// ==========================================
// 3. РЕГИСТРАЦИЯ AI ИНСТРУМЕНТОВ
// ==========================================

export interface Workspace {
	sendFile(data: SendFile): Promise<unknown>
	chats: ExtensionContext['chats']
	folders(): Promise<AiChat[]>
	create(parentId: string | null, type: 'folder' | 'chat', name: string): Promise<unknown>
	profiles(): unknown
	switchProfile(data: { id?: string; name?: string }): Promise<unknown>
}

export function registerAiHandlers(
	registry: AiToolRegistry,
	gateway: AiGateway,
	provider: AiDataProvider,
	workspace: Workspace,
	notify: (event: string, data: unknown) => void
): void {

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

	registerMutations(register, provider, workspace)

	register('files:send', {
		enabled: true,
		permission: 'files.write',
		description: 'Отправить фото, видео, аудио или документ в чат. Передайте name и text (UTF-8) или name и base64 (до 768 КиБ). Для больших файлов загрузите байты POST /files?name=... на сервер Snapi и передайте только полученный fileId. caption — подпись.',
		inputSchema: fileSchema
	}, async (data, context) => {
		context.assertChatAccess(data.chatId)
		return workspace.sendFile(data)
	})

	const schema = (properties = {}, required: string[] = []) => ({
		type: 'object', properties, required, additionalProperties: false
	})
	const name = { type: 'string', pattern: '\\S', maxLength: 120 }
	const id = { type: 'string', minLength: 1, maxLength: 256 }

	register('profile:list', {
		enabled: true,
		description: 'Список профилей и ID активного профиля',
		permission: 'profiles.read',
		inputSchema: schema()
	}, async () => workspace.profiles())

	register('profile:create', {
		enabled: true,
		description: 'Создать и активировать профиль с перезапуском сервера',
		permission: 'profiles.manage',
		inputSchema: schema({ name }, ['name'])
	}, ({ name }) => workspace.switchProfile({ name }))

	register('profile:switch', {
		enabled: true,
		description: 'Переключить профиль по ID с перезапуском сервера',
		permission: 'profiles.manage',
		inputSchema: schema({ id }, ['id'])
	}, ({ id }) => workspace.switchProfile({ id }))

	register('folder:list', {
		enabled: true,
		description: 'Все папки активного профиля с ID родительских папок',
		permission: 'folders.read',
		inputSchema: schema()
	}, () => workspace.folders())

	for (const type of ['folder', 'chat'] as const) {
		register(type + ':create', {
			enabled: true,
			description: 'Создать ' + (type === 'folder' ? 'папку' : 'чат') + ' в корне или в папке parentId',
			permission: 'chats.create',
			inputSchema: schema({ name, parentId: id }, ['name'])
		}, async ({ name, parentId }) => {
			if (parentId && !(await workspace.folders()).some(folder => folder.id === parentId)) {
				throw new Error('Папка не найдена')
			}
			return workspace.create(parentId ?? null, type, name.trim())
		})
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
					name: chat.name,
					parentId: chat.parentId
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
				: (await provider.getChats()).map(chat => chat.id)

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
		}
	)

	// ========================================
	// 8. NOTES: CREATE
	// ========================================

	register(
		'notes:create',

		{
			enabled: true,

			description: 'Создать заметку. Для кода укажите format=code и language, для Markdown — format=markdown. В обычном тексте Snapi распознаёт формат автоматически.',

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

					format: { type: 'string', enum: ['text', 'markdown', 'code'] },
					language: { type: 'string', maxLength: 64, pattern: "^[a-zA-Z0-9_+#.-]+$" },
					fileName: { type: 'string', maxLength: 255 },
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

			const content = data.content

			if (!content.trim()) {
				throw new Error('Заметка не может быть пустой')
			}

			// Создание заметки через хранилище

			const note = await provider.createNote({
				...data,

				content
			})

			// Проверка результата

			if (note.chatId !== data.chatId) {
				throw new Error('Некорректный результат создания заметки')
			}

			context.assertChatAccess(note.chatId)

			// Уведомление об операции ИИ

			notify('ai:action', {
				agentId: context.agent.id,
				action: 'notes:create',
				status: 'success',
				timestamp: Date.now()
			})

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
