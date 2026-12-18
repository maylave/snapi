import type { AiExecutionContext, AiHandler } from './AiGateway.js'
import { ToolInputError } from './AiGateway.js'
import type { AiDataProvider, Workspace } from './aiHandlers.js'
import type { AiToolOptions } from './types.js'

type Register = (action: string, options: AiToolOptions, handler: AiHandler) => void

const id = { type: 'string', pattern: '\\S', maxLength: 256 }
const text = { type: 'string', pattern: '\\S' }

function schema(properties: Record<string, unknown>, required = Object.keys(properties)) {
	return { type: 'object', properties, required, additionalProperties: false }
}

export function registerMutations(register: Register, provider: AiDataProvider, workspace: Workspace) {
	for (const type of ['chat', 'folder'] as const) {
		const folder = type === 'folder'
		const label = folder ? 'папку' : 'чат'

		async function findNode(nodeId: string, context: AiExecutionContext) {
			if (folder && !context.agent.allChats) throw new ToolInputError('Нет доступа к папкам')
			if (!folder) context.assertChatAccess(nodeId)
			const nodes = folder ? await workspace.folders() : await provider.getChats()
			const node = nodes.find(item => item.id === nodeId)
			if (!node) throw new ToolInputError('Объект не найден или указан неверный тип')
			return node
		}

		register(type + ':rename', {
			enabled: true,
			permission: folder ? 'folders.update' : 'chats.update',
			description: 'Переименовать ' + label + ' по ID',
			inputSchema: schema({ id, name: { ...text, maxLength: 120 } })
		}, async (data, context) => {
			const node = await findNode(data.id, context)
			const name = data.name.trim()
			await workspace.chats.updateNode(node.id, { name })
			return { ...node, name }
		})

		register(type + ':move', {
			enabled: true,
			permission: folder ? 'folders.update' : 'chats.update',
			description: 'Переместить ' + label + ' в папку parentId или в корень при parentId = null',
			inputSchema: schema({ id, parentId: { anyOf: [id, { type: 'null' }] } })
		}, async ({ id, parentId }, context) => {
			const node = await findNode(id, context)
			if (parentId !== null) {
				const parents = new Map((await workspace.folders()).map(item => [item.id, item.parentId]))
				const visited = new Set([id])
				let cursor: string | null = parentId
				while (cursor !== null) {
					if (visited.has(cursor)) throw new ToolInputError('Перемещение создаст цикл')
					visited.add(cursor)
					const parent = parents.get(cursor)
					if (parent === undefined) throw new ToolInputError('Родительская папка не найдена')
					cursor = parent
				}
			}
			if (node.parentId !== parentId) await workspace.chats.moveNode(id, parentId)
			return { ...node, parentId }
		})

		register(type + ':delete', {
			enabled: true,
			permission: folder ? 'folders.delete' : 'chats.delete',
			description: folder
				? 'Удалить папку. Для удаления со всеми вложенными папками, чатами и заметками укажите recursive=true'
				: 'Удалить чат и все его сообщения без возможности восстановления',
			inputSchema: folder ? schema({ id, recursive: { type: 'boolean' } }, ['id']) : schema({ id })
		}, async ({ id, recursive }, context) => {
			await findNode(id, context)
			if (folder && !recursive) {
				const nodes = [...await workspace.folders(), ...await provider.getChats()]
				if (nodes.some(node => node.parentId === id)) {
					throw new ToolInputError('Папка не пуста. Для удаления содержимого требуется recursive=true')
				}
			}
			await workspace.chats.deleteNode(id)
			return { id, deleted: true }
		})
	}

	register('notes:edit', {
		enabled: true,
		permission: 'notes.update',
		description: 'Заменить текст своей заметки по chatId и noteId, сохранив вложения',
		inputSchema: schema({ chatId: id, noteId: id, content: { ...text, maxLength: 50000 } })
	}, async ({ chatId, noteId, content }) => {
		await provider.editNote(chatId, noteId, content.trim())
		return { chatId, noteId, updated: true }
	})

	register('notes:delete', {
		enabled: true,
		permission: 'notes.delete',
		description: 'Удалить заметку целиком, включая все блоки сообщения, по chatId и noteId',
		inputSchema: schema({ chatId: id, noteId: id })
	}, async ({ chatId, noteId }) => {
		await provider.deleteNote(chatId, noteId)
		return { chatId, noteId, deleted: true }
	})
}
