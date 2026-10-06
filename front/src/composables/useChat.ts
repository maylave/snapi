// src/composables/useChat.ts
import type { Attachment, AudioAttachment, FileAttachment } from '@/types/attachment'
import type {
  AudioBlock,
  Chat,
  CodeBlock,
  FileBlock,
  ImageBlock,
  Message,
  MessageBlock,
  TextBlock,
} from '@/types/message'
import { computed, nextTick, ref } from 'vue'

import { useNotifications } from '@/composables/useNotifications'
import { parseMessageCommand } from '@/utils/messageParser'
import { useChatState } from './useChatState'
import { prepareFile } from './useMessageBuilder'

export interface HistoryItem {
  text: string
  messageId: number | string
}

export interface HistoryGroup {
  label: string
  items: HistoryItem[]
}

export function useChat(props: { chat?: Chat }) {
  const { messages, messagesContainer, scrollToBottom } = useChatState(props)
  const newMessage = ref('')
  const isRecording = ref(false)

  const { addNotification, removeNotification } = useNotifications()

  const formatDateGroup = (date: Date): string => {
    const today = new Date()
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)

    if (date.toDateString() === today.toDateString()) return 'Сегодня'
    if (date.toDateString() === yesterday.toDateString()) return 'Вчера'

    return new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'long',
    }).format(date)
  }

  const extractTextFromMessage = (msg: Message): string | null => {
    if (!msg.blocks || msg.blocks.length === 0) return null
    const textBlock = msg.blocks.find((b) => ['text', 'note', 'list', 'todo'].includes(b.type)) as
      | TextBlock
      | undefined

    return textBlock ? textBlock.content : null
  }

  const historyGroups = computed<HistoryGroup[]>(() => {
    const msgs = messages.value
    if (!msgs || msgs.length === 0) return []

    const groupsMap = new Map<
      string,
      { label: string; items: Map<string, HistoryItem>; timestamp: number }
    >()

    for (const msg of msgs) {
      const text = extractTextFromMessage(msg)
      if (!text || text.trim().length === 0) continue

      const dateObj = new Date(msg.timestamp)
      const dateKey = dateObj.toDateString()
      const label = formatDateGroup(dateObj)

      if (!groupsMap.has(dateKey)) {
        groupsMap.set(dateKey, {
          label,
          items: new Map(),
          timestamp: dateObj.getTime(),
        })
      }

      const shortText = text.length > 50 ? text.substring(0, 47) + '...' : text

      const group = groupsMap.get(dateKey)!
      if (!group.items.has(shortText)) {
        group.items.set(shortText, {
          text: shortText,
          messageId: msg.id,
        })
      }
    }

    return Array.from(groupsMap.values())
      .sort((a, b) => b.timestamp - a.timestamp)
      .map((group) => ({
        label: group.label,
        items: Array.from(group.items.values()).slice(0, 6),
      }))
  })

  const scrollToMessage = (messageId: number | string, container: HTMLElement | null) => {
    if (!container) return

    const messageElement = container.querySelector(
      `[data-message-id="${messageId}"]`,
    ) as HTMLElement

    if (messageElement) {
      messageElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
      messageElement.classList.add('highlight-message')
      setTimeout(() => messageElement.classList.remove('highlight-message'), 2000)
    }
  }

  const deleteMessage = async (id: number) => {
    if (!props.chat?.id) return
    const originalMessages = [...messages.value]
    messages.value = messages.value.filter((m) => m.id !== id)

    try {
      const result = await window.api.messages.delete(id)
      if (!result.success) messages.value = originalMessages
    } catch (err) {
      messages.value = originalMessages
    }
  }

  // 🌟 МЕТОД: Редактирование сообщения с исправленной типизацией
  const editMessage = async (id: number, newText: string) => {
    const msgIndex = messages.value.findIndex((m) => m.id === id)
    if (msgIndex === -1) return

    const originalMessage = messages.value[msgIndex]

    // Явная проверка для TypeScript, чтобы исключить undefined
    if (!originalMessage) return

    const { type: blockType, content: actualText } = parseMessageCommand(newText.trim())

    // Копируем существующие блоки, чтобы не потерять файлы и картинки
    const updatedBlocks = originalMessage.blocks ? [...originalMessage.blocks] : []

    // Ищем, есть ли уже текстовый блок
    const textBlockIndex = updatedBlocks.findIndex((b) =>
      ['text', 'note', 'list', 'todo'].includes(b.type),
    )

    if (textBlockIndex !== -1) {
      if (actualText) {
        // Обновляем существующий текстовый блок
        updatedBlocks[textBlockIndex] = {
          ...updatedBlocks[textBlockIndex],
          type: blockType,
          content: actualText,
        } as TextBlock
      } else {
        // Если текст стерли, удаляем текстовый блок
        updatedBlocks.splice(textBlockIndex, 1)
      }
    } else if (actualText) {
      // Если текстового блока не было, добавляем его
      updatedBlocks.push({
        id: crypto.randomUUID(),
        type: blockType,
        content: actualText,
      } as TextBlock)
    }

    // Оптимистичное обновление UI с явным указанием типа
    messages.value[msgIndex] = {
      ...originalMessage,
      text: actualText || undefined,
      blocks: updatedBlocks,
    } as Message

    if (typeof window !== 'undefined' && window.api) {
      try {
        const result = await window.api.messages.edit({
          id,
          textContent: actualText || undefined,
          blocks: updatedBlocks,
        })

        if (!result.success) throw new Error('API returned failure status')
      } catch (error) {
        // Откат при ошибке
        messages.value[msgIndex] = originalMessage
        addNotification({
          type: 'error',
          title: 'Ошибка',
          message: 'Произошла ошибка при редактировании сообщения',
          duration: 3000,
        })
      }
    }
  }

  const toggleMessageLabel = async (
    messageId: number,
    labelType: string,
    action: 'add' | 'remove',
  ) => {
    const msg = messages.value.find((m) => m.id === messageId)
    if (msg) {
      const currentLabels = msg.labels || []
      if (action === 'add' && !currentLabels.includes(labelType)) {
        msg.labels = [...currentLabels, labelType]
      } else if (action === 'remove') {
        msg.labels = currentLabels.filter((l) => l !== labelType)
      }
    }
    if (typeof window !== 'undefined' && window.api) {
      try {
        await window.api.messages.toggleLabel(messageId, labelType, action)
      } catch (err) {
        console.error('Ошибка сохранения ярлыка:', err)
      }
    }
  }

  // Очистка временных ссылок (Blob URL) для предотвращения утечек памяти
  const cleanupTempUrls = (blocks: MessageBlock[]) => {
    blocks.forEach((block) => {
      if ('fileUrl' in block && block.fileUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(block.fileUrl)
      }
    })
  }

  const sendMessage = async (attachments: Attachment[] = []) => {
    const rawText = newMessage.value.trim()
    if (!rawText && attachments.length === 0) return
    if (!props.chat?.id) return

    newMessage.value = ''
    const { type: blockType, content: actualText } = parseMessageCommand(rawText)

    const fileAttachments = attachments.filter(
      (a): a is FileAttachment | AudioAttachment => a.kind === 'file' || a.kind === 'audio',
    )

    let uploadNotifId: string | null = null
    if (fileAttachments.length > 0) {
      uploadNotifId = addNotification({
        type: 'upload',
        title: 'Отправка файлов',
        message: `Подготовка и сохранение ${fileAttachments.length} файла(ов)...`,
        duration: 0,
      })
    }

    // Подготавливаем файлы и ЗАРАНЕЕ генерируем для них постоянные ID
    const prepared = []
    for (const attachment of fileAttachments) {
      const result = await prepareFile(attachment.file)
      if (result) prepared.push({ ...result, blockId: crypto.randomUUID() })
    }

    const textBlockId = crypto.randomUUID()
    const tempBlocks: MessageBlock[] = []

    if (actualText) {
      tempBlocks.push({
        id: textBlockId,
        type: blockType,
        content: actualText,
      } as MessageBlock)
    }

    // Формируем блоки с использованием сгенерированных ID
    for (const item of prepared) {
      const baseBlock = {
        id: item.blockId,
        fileName: item.file.name,
        fileSize: item.fileSize,
        fileUrl: item.fileUrl,
      }

      if (item.textContent !== undefined)
        tempBlocks.push({
          ...baseBlock,
          type: 'code',
          textContent: item.textContent,
        } satisfies CodeBlock)
      else if (item.fileType === 'audio')
        tempBlocks.push({ ...baseBlock, type: 'audio' } satisfies AudioBlock)
      else if (item.fileType === 'image')
        tempBlocks.push({ ...baseBlock, type: 'image' } as ImageBlock)
      else
        tempBlocks.push({ ...baseBlock, type: 'file', fileKind: item.fileType } satisfies FileBlock)
    }

    const tempMessage: Message = {
      id: Date.now() + Math.random(),
      timestamp: new Date(),
      blocks: tempBlocks,
      senderId: 'current-user-id',
      chatId: String(props.chat.id),
    }

    // Оптимистичное обновление UI
    messages.value = [...messages.value, tempMessage]

    await nextTick()
    await scrollToBottom()

    if (typeof window !== 'undefined' && window.api) {
      try {
        const savedBlocks: MessageBlock[] = []

        if (actualText) {
          const tb = tempBlocks.find((b) => b.id === textBlockId)
          if (tb) savedBlocks.push(tb)
        }

        for (const item of prepared) {
          let permanentUrl: string | null = null
          const filePath = (item.file as any).path

          if (filePath && window.api.files.saveToDiskFromPath) {
            permanentUrl = await window.api.files.saveToDiskFromPath({
              chatId: String(props.chat.id),
              fileName: item.file.name,
              sourcePath: filePath,
              fileType: item.fileType,
              fileSize: item.fileSize,
            })
          } else {
            const buffer = await item.file.arrayBuffer()
            permanentUrl = await window.api.files.saveToDisk({
              chatId: String(props.chat.id),
              fileName: item.file.name,
              buffer: buffer,
              fileType: item.fileType,
              fileSize: item.fileSize,
            })
          }

          if (!permanentUrl) continue

          const tempBlock = tempBlocks.find((b) => b.id === item.blockId)
          if (tempBlock) {
            savedBlocks.push({
              ...tempBlock,
              fileUrl: permanentUrl,
            } as MessageBlock)
          }
        }

        const result = await window.api.messages.createWithBlocks({
          chatId: String(props.chat.id),
          senderId: 'current-user-id',
          text: actualText || undefined,
          blocks: savedBlocks,
        })

        if (result.success && result.data) {
          const idx = messages.value.findIndex((m) => m.id === tempMessage.id)
          if (idx !== -1) {
            messages.value[idx] = result.data
            cleanupTempUrls(tempBlocks)
          }

          if (uploadNotifId) {
            removeNotification(uploadNotifId)
            addNotification({
              type: 'success',
              title: 'Отправлено',
              message: 'Файлы успешно загружены',
              duration: 3000,
            })
          }
        } else {
          throw new Error('API returned failure status')
        }
      } catch (error) {
        messages.value = messages.value.filter((m) => m.id !== tempMessage.id)
        cleanupTempUrls(tempBlocks)

        if (uploadNotifId) removeNotification(uploadNotifId)

        addNotification({
          type: 'error',
          title: 'Ошибка',
          message: 'Произошла ошибка при отправке сообщения',
          duration: 3000,
        })
      }
    }
  }

  return {
    messages,
    newMessage,
    messagesContainer,
    isRecording,
    historyGroups,
    deleteMessage,
    editMessage,
    sendMessage,
    scrollToMessage,
    toggleMessageLabel,
    toggleVoiceRecording: () => {
      isRecording.value = !isRecording.value
    },
  }
}
