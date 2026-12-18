import { parseChatMarkdown } from "@/utils/chatMarkdown";
// import { rememberChat } from "@/services/chatMemory";
import { useMessageMarks } from '@/stores/messageMarks'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api } from '@/api/client'
import { readHistoryCache, writeHistoryCache } from '@/utils/historyCache'
import type { ServerMessage } from '@/api/protocol'
import type { Message, AnyMessageContent } from '@/types/message'
import type { EditorBlock } from '@/types/editor.types'
import type { ChatAttachment } from '@/config/chatInput'
import { maxSourcePreviewBytes } from '@/config/chatFileViewers'
import { useNodeStore } from '@/stores/node'

// Импортируем наши вынесенные утилиты
import { parseContent, withUrls } from './parsers'
import {
	attachmentBlocks,
	fileToContent,
	editorBlockToContent,
	buildContentFromPayload,
	messageToChatInputPayload
} from './converters'
import { parseMessageContentWithCode } from '@/utils/codeDetection'
import { useWordFrequencyStore } from '@/stores/wordFrequency'
import { useColorMemoryStore } from '@/stores/colorMemory'

const PAGE_SIZE = 30

type IncomingItem = {
	chatId: string
	fileName?: string
}

export const useMessagesStore = defineStore('messages', () => {
	const cached = readHistoryCache<Omit<Message, 'timestamp'> & { timestamp: string }>('messages')
	const cachedIds = new Set(cached.map(message => message.id))
	const messages = ref<Message[]>(cached.map(message => ({
		...message, timestamp: new Date(message.timestamp), content: withUrls(message.content)
	})))
	watch(messages, value => writeHistoryCache('messages', value.filter(message => !message.transient).slice(-300)), { deep: true })
	const myDeviceId = ref<string | null>(null)
	const hasMore = ref<Record<string, boolean>>({})

	const incoming = ref(new Map<string, IncomingItem>())
	const incomingTimers = new Map<string, ReturnType<typeof setTimeout>>()

	function setIncoming(key: string, item?: IncomingItem) {
		clearTimeout(incomingTimers.get(key))
		incomingTimers.delete(key)
		if (item) {
			incoming.value.set(key, item)
			const timeout = item.fileName !== undefined ? 300_000 : 60_000
			incomingTimers.set(key, setTimeout(() => setIncoming(key), timeout))
		} else {
			incoming.value.delete(key)
		}
	}

	const sending = ref(0)
	const isSending = computed(() => sending.value > 0)

	// Продвинутый редактор
	const isEditorOpen = ref(false)
	const draftText = ref('')

	const openEditor = (initialText = '') => {
		draftText.value = initialText
		isEditorOpen.value = true
	}

	const closeEditor = () => {
		isEditorOpen.value = false
	}

	// Редактирование и ответы на сообщения в основном инпуте
	const editingMessage = ref<Message | null>(null)
	const replyingMessage = ref<Message | null>(null)

	const startEditMessage = (msg: Message) => {
		editingMessage.value = msg
		replyingMessage.value = null
	}

	const cancelEditMessage = () => {
		editingMessage.value = null
	}

	const startReplyMessage = (msg: Message) => {
		replyingMessage.value = msg
		editingMessage.value = null
	}

	const cancelReplyMessage = () => {
		replyingMessage.value = null
	}

	/* ---------- Кто я ---------- */
	let mePromise: Promise<void> | null = null
	const ensureMe = () =>
		(mePromise ??= api
			.request('app:me')
			.then(me => {
				myDeviceId.value = me.deviceId
			})
			.catch(e => {
				mePromise = null
				throw e
			}))

	/* ---------- Преобразование данных сервера в сообщение UI ---------- */
	const toMessage = (raw: ServerMessage): Message => {
		const content = parseContent(raw.content)
		const isOwn = raw.senderId === myDeviceId.value

		return {
			transient: raw.transient,
			id: String(raw.id),
			chatId: raw.chatId,
			content: withUrls(content.blocks),
			timestamp: new Date(raw.createdAt ?? content.createdAt ?? Date.now()),
			isOwn,
			sender: isOwn ? undefined : raw.senderId
		}
	}

	/** Добавляет/обновляет сообщения без дубликатов и сортирует по дате */
	const upsert = (list: Message[]) => {
		const byId = new Map(messages.value.map(m => [m.id, m]))
		for (const m of list) {
			byId.set(m.id, m)
			useMessageMarks().indexText(m)
		}
		messages.value = [...byId.values()].sort(
			(a, b) => a.timestamp.getTime() - b.timestamp.getTime()
		)

		// Автоматически индексируем цвета из сообщений в память чата
		try {
			const colorStore = useColorMemoryStore()
			for (const m of list) {
				if (m.transient || !Array.isArray(m.content)) continue
				for (const blk of m.content) {
					if ((blk as any).type === 'color' && (blk as any).value) {
						colorStore.rememberColor(
							(blk as any).value,
							(blk as any).label,
							(m as any).chatId,
							'chat'
						)
					}
				}
			}
		} catch {}
	}

	/* ---------- Загрузка истории ---------- */
	const loadedChats = new Set<string>()

	const fetchPage = async (chatId: string, offset: number) => {
		await ensureMe()
		const rows = await api.request('message:load', {
			chatId,
			limit: PAGE_SIZE,
			offset
		})
		if (offset === 0 && cachedIds.size) {
			messages.value = messages.value.filter(message => {
				if (message.chatId !== chatId || !cachedIds.has(message.id)) return true
				cachedIds.delete(message.id)
				return false
			})
		}
		upsert(rows.map(toMessage))
		return rows.length
	}

	const loadMessages = async (chatId?: string) => {
		const nodeStore = useNodeStore()
		const targetChatId = chatId || nodeStore.activeChatId || 'hello'

		loadedChats.add(targetChatId)

		if (api.status.value !== 'open') {
			await new Promise<void>(resolve => {
				const timer = setTimeout(resolve, 1500)
				const unbind = api.onOpen(() => {
					clearTimeout(timer)
					unbind()
					resolve()
				})
			})
		}

		if (api.status.value !== 'open') return
		try {
			const count = await fetchPage(targetChatId, 0)
			hasMore.value[targetChatId] = count === PAGE_SIZE
		} catch (error) {
			console.warn('[History] Could not refresh chat', error)
		}
	}

	const loadLinkedMessage = async (chatId: string, messageId: string) => {
		if (api.status.value !== 'open') {
			return messages.value.some(message => message.id === messageId && message.chatId === chatId)
		}
		await ensureMe()
		const row = await api.request('message:get', { chatId, messageId })
		if (!row) return false
		cachedIds.delete(messageId)
		upsert([toMessage(row)])
		return true
	}

	const loadAllChatsMessages = async () => {
		const nodeStore = useNodeStore()
		const chatNodes = nodeStore.nodes.filter(n => n.type === 'chat')
		const unLoaded = chatNodes.filter(n => !loadedChats.has(n.id))
		if (unLoaded.length === 0) return
		await Promise.allSettled(unLoaded.map(n => loadMessages(n.id)))
	}

	const loadOlder = async (chatId?: string) => {
		const nodeStore = useNodeStore()
		const targetChatId = chatId || nodeStore.activeChatId || 'hello'

		if (hasMore.value[targetChatId] === false) return
		const offset = messages.value.filter(m => m.chatId === targetChatId).length
		const count = await fetchPage(targetChatId, offset)
		hasMore.value[targetChatId] = count === PAGE_SIZE
	}

	/* ---------- Отправка ---------- */
	const withSending = async <T>(fn: () => Promise<T>): Promise<T> => {
		sending.value++
		try {
			return await fn()
		} finally {
			sending.value--
		}
	}

	const send = async (blocks: AnyMessageContent[], chatId: string) => {
		const saved = await api.request('message:send', { chatId, content: { blocks } })
		// const learnedMessage = toMessage(saved)
		// rememberChat(learnedMessage.chatId, learnedMessage.content.map(block => block.type === "text" ? block.text : block.type === "file" ? block.name : "").join(" "))
		upsert([{ ...toMessage(saved), isOwn: true, sender: undefined }])
	}

	const sendFromEditor = (blocks: EditorBlock[], chatId?: string) =>
		withSending(async () => {
			const nodeStore = useNodeStore()
			const targetChatId = chatId || nodeStore.activeChatId || 'hello'

			const parts = (await Promise.all(blocks.map(async block => {
        if (block.type === "file" && block.file) return attachmentBlocks(block.file, block.name)
        if (block.type === "text" && block.variant === "normal") {
          return parseChatMarkdown(block.text).map(part => ({ ...part, align: block.align, highlight: block.highlight }))
        }
        return editorBlockToContent(block)
      }))).flat()
			const content = parts.filter((p): p is AnyMessageContent => p !== null)
			const text = draftText.value
			if (!content.length) return

			if (text) {
				try {
					const wordStore = useWordFrequencyStore()
					wordStore.learnFromText(text)
				} catch {}
			}

			await send(content, targetChatId)
			draftText.value = ''
		})

	const sendFromChatInput = (
		payload: { text: string; attachments: ChatAttachment[] },
		chatId?: string
	) =>
		withSending(async () => {
			const nodeStore = useNodeStore()
			let targetChatId = chatId || nodeStore.activeChatId

			const content = await buildContentFromPayload(payload)
			if (!content.length) return
			if (!targetChatId) {
				const title = Array.from(payload.text.trim().replace(/\s+/g, " ")).slice(0, 48).join("") || "Новый чат"
				const chat = await nodeStore.createNode({type:"chat",label:title,requireServer:true})
				if (!chat) throw Error("Не удалось создать чат. Проверьте соединение.")
				targetChatId = chat.id
			}

			if (payload.text.trim()) {
				try {
					const wordStore = useWordFrequencyStore()
					wordStore.learnFromText(payload.text.trim())
				} catch {}
			}

			// Запоминание цветов из отправленных вложений и текста
			try {
				const colorStore = useColorMemoryStore()
				for (const att of payload.attachments) {
					if (att.kind === 'color' && att.color) {
						colorStore.rememberColor(att.color, att.title, targetChatId, 'chat')
					}
				}
				if (payload.text.trim()) {
					colorStore.scanTextForColors(payload.text.trim(), targetChatId)
				}
			} catch {}

			await send(content, targetChatId)
		})

	/* ---------- Правка и удаление ---------- */
	const editMessage = async (messageId: string, blocks: AnyMessageContent[]) => {
		const old = messages.value.find(message => message.id === messageId)
		await api.request('message:edit', {
			messageId,
			newContent: { blocks, createdAt: old?.timestamp.getTime() ?? Date.now() }
		})
		const saved = messages.value.find(message => message.id === messageId)
		if (saved) {
			saved.content = withUrls(blocks)
			;(saved as any).isEdited = true
		}
	}

	const editTextBlock = async (
		messageId: string,
		index: number,
		original: AnyMessageContent,
		text: string,
	) => {
		const locate = () => {
			const message = messages.value.find(item => item.id === messageId)
			if (!message?.isOwn || message.transient) throw new Error('Сообщение недоступно для редактирования.')
			if (message.content[index] !== original) throw new Error('Вложение изменилось. Откройте его снова.')
			return message
		}
		locate()
		let replacement: AnyMessageContent
		if (original.type === 'file' && 'name' in original && typeof original.name === 'string') {
			const file = new File([text], original.name, { type: 'text/plain;charset=utf-8' })
			if (file.size > maxSourcePreviewBytes) throw new Error('Файл превышает лимит редактора в 512 КБ.')
			replacement = { ...original, ...await fileToContent(file) }
		} else if (original.type === 'code') {
			replacement = { ...original, code: text }
		} else {
			throw new Error('Формат недоступен для редактирования.')
		}
		const message = locate()
		await editMessage(messageId, message.content.map((block, position) => position === index ? replacement : block))
	}

	const saveEditedMessage = async (
		messageId: string,
		payload: { text: string; attachments: ChatAttachment[] },
		chatId?: string
	) => {
		const nodeStore = useNodeStore()
		const targetChatId = chatId || nodeStore.activeChatId || 'hello'

		const blocks = await buildContentFromPayload(payload)
		if (!blocks.length) return

		await editMessage(messageId, blocks)
		if (editingMessage.value?.id === messageId) editingMessage.value = null

		if (payload.text.trim()) {
			try {
				const wordStore = useWordFrequencyStore()
				wordStore.learnFromText(payload.text.trim())
			} catch {}
		}

		try {
			const colorStore = useColorMemoryStore()
			for (const att of payload.attachments) {
				if (att.kind === 'color' && att.color) {
					colorStore.rememberColor(att.color, att.title, targetChatId, 'chat')
				}
			}
			if (payload.text.trim()) {
				colorStore.scanTextForColors(payload.text.trim(), targetChatId)
			}
		} catch {}

	}

	const deleteMessage = async (messageId: string, chatId?: string) => {
		const nodeStore = useNodeStore()
		const targetChatId = chatId || nodeStore.activeChatId || 'hello'

		// Оптимистичное удаление сразу
		messages.value = messages.value.filter(m => m.id !== String(messageId))
		if (editingMessage.value?.id === String(messageId)) {
			editingMessage.value = null
		}
		if (replyingMessage.value?.id === String(messageId)) {
			replyingMessage.value = null
		}

		try {
			await api.request('message:delete', { messageId, chatId: targetChatId })
			useMessageMarks().remove(String(messageId))
		} catch (e) {
			console.error('[messages] Ошибка при удалении сообщения:', e)
		}
	}

	/* ---------- Подписка на сокет ---------- */
	let initialized = false

	const init = () => {
		if (initialized) return
		initialized = true

		loadedChats.add('hello')

		api.on('file:transfer', ({ chatId, deviceId, fileId, fileName, type, status }) => {
			if (type !== 'download' || !chatId) return
			const key = JSON.stringify(['file', chatId, deviceId, fileId])
			const active = status === 'started' || status === 'transferring'
			setIncoming(key, active ? { chatId, fileName } : undefined)
		})

		api.on('message:receiving', ({ chatId, deviceId, messageId, receiving }) => {
			const key = JSON.stringify(['message', chatId, deviceId, messageId])
			setIncoming(key, receiving ? { chatId } : undefined)
		})

		watch(api.status, status => {
			if (status !== 'open') {
				for (const key of incomingTimers.keys()) setIncoming(key)
			}
		})

		api.on('message:new', async ({ message }) => {
			await ensureMe().catch(() => {})
			const entry = toMessage(message)
			const exists = messages.value.some(item => item.id === entry.id)
			if (!exists && myDeviceId.value && !entry.isOwn) useNodeStore().noteUnread(entry.chatId, entry.id)
			upsert([entry])
		})

		api.on('message:edited', ({ messageId, newContent }) => {
			const msg = messages.value.find(m => m.id === String(messageId))
			if (msg) {
				msg.content = withUrls(parseContent(newContent).blocks)
				useMessageMarks().indexText(msg)
			}
		})

		api.on('storage:messages-cleared', () => {
			messages.value = []
			cachedIds.clear()
			cancelEditMessage()
			cancelReplyMessage()
			useNodeStore().clearUnread()
		})

		api.on('message:deleted', ({ messageId }) => {
			useNodeStore().clearDeletedUnread(String(messageId))
			useMessageMarks().remove(String(messageId))
			messages.value = messages.value.filter(m => m.id !== String(messageId))
		})

		const resync = () =>
			Promise.all([...loadedChats].map(id => fetchPage(id, 0))).catch(e =>
				console.error('[messages] Не удалось синхронизировать историю:', e)
			)

		api.onOpen(resync)
		if (api.status.value === 'open') void resync()
	}

	return {
		messages,
		incoming,
		myDeviceId,
		hasMore,
		isSending,
		isEditorOpen,
		draftText,
		openEditor,
		closeEditor,
		// Редактирование и ответы
		editingMessage,
		replyingMessage,
		startEditMessage,
		cancelEditMessage,
		startReplyMessage,
		cancelReplyMessage,
		saveEditedMessage,
		editTextBlock,
		init,
		loadMessages,
		loadLinkedMessage,
		loadOlder,
		loadAllChatsMessages,
		sendFromEditor,
		sendFromChatInput,
		editMessage,
		deleteMessage
	}
})
