import { Readable } from 'node:stream'
import { ToolInputError } from './AiGateway.js'
import type { ExtensionContext } from '../index.js'

export interface SendFile {
	chatId: string
	fileId?: string
	name?: string
	base64?: string
	text?: string
	caption?: string
}

export const fileSchema = {
	type: 'object',
	properties: {
		chatId: { type: 'string', minLength: 1, maxLength: 200 },
		fileId: { type: 'string', pattern: '^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$' },
		name: { type: 'string', minLength: 1, maxLength: 255 },
		base64: { type: 'string', minLength: 1, maxLength: 1048576 },
		text: { type: 'string', maxLength: 250000 },
		caption: { type: 'string', maxLength: 50000 }
	},
	required: ['chatId'],
	additionalProperties: false
}

function decode(data: SendFile) {
	if (data.text !== undefined) return Buffer.from(data.text, 'utf8')
	const bytes = Buffer.from(data.base64 ?? '', 'base64')
	if (!bytes.length || bytes.toString('base64') !== data.base64) {
		throw new ToolInputError('Передайте стандартный Base64 без пробелов и префикса data:')
	}
	return bytes
}

function displaySize(size: number) {
	const units = ['B', 'KB', 'MB', 'GB', 'TB']
	const index = Math.min(4, Math.floor(Math.log(Math.max(1, size)) / Math.log(1024)))
	return Number((size / 1024 ** index).toFixed(2)) + ' ' + units[index]
}

export async function sendFile(context: ExtensionContext, data: SendFile) {
	const { chatId, base64, text, fileId } = data
	if ([base64, text, fileId].filter(value => value !== undefined).length !== 1) {
		throw new ToolInputError('Передайте одно поле: text, base64 или fileId')
	}
	const name = data.name?.trim()
	if (fileId ? data.name !== undefined : !name || /[\\/\x00-\x1f<>:"|?*]/.test(name) || /[. ]$/.test(name)) {
		throw new ToolInputError('Укажите имя файла без пути только для text или base64')
	}
	if (!(await context.listNodes('chat')).some(chat => chat.id === chatId)) {
		throw new ToolInputError('Чат не найден')
	}
	const { files, messages, server } = context
	const bytes = fileId ? null : decode(data)
	const file = bytes
		? await files.save(Readable.from([bytes]), name!, 'application/octet-stream', bytes.length)
		: await files.get(fileId!)
	try {
		const category = file.mime.split('/')[0]
		const type = category === 'image' || category === 'video' || category === 'audio' ? category : 'file'
		const url = 'http://127.0.0.1:' + server.getActivePort() + '/files/' + file.id
		const block = { type, url, fileId: file.id, name: file.name, size: displaySize(file.size), alt: file.name }
		const caption = data.caption?.trim()
		const blocks = caption ? [block, { type: 'text', text: caption }] : [block]
		const message = await messages.sendMessage(chatId, { createdAt: Date.now(), blocks })
		if (!message) throw new Error('Вложение не отправлено')
		return { chatId, noteId: message.id, fileId: file.id, type, name: file.name, size: file.size }
	} catch (error) {
		if (bytes) await files.discard(file.id)
		throw error
	}
}
