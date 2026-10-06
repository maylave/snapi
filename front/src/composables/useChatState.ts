import type { Chat, Message } from '@/types/message'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { collectBlobUrls } from './useMessageBuilder'

export function useChatState(props: { chat?: Chat }) {
  const messages = ref<Message[]>([])
  const messagesContainer = ref<HTMLElement | null>(null)

  // Переменная для хранения функции отписки
  let unsubscribeSync: (() => void) | undefined

  const scrollToBottom = async () => {
    await nextTick()
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight
    }
  }

  // ✅ Выносим логику получения данных в отдельную функцию
  const loadMessages = async () => {
    if (!props.chat?.id) return

    if (typeof window !== 'undefined' && window.api?.messages) {
      try {
        const result = await window.api.messages.get(String(props.chat.id))

        if (result.success && result.data) {
          // Проверяем, изменилось ли количество, чтобы избежать лишних прыжков скролла
          const isNewMessages = messages.value.length !== result.data.length
          messages.value = result.data

          if (isNewMessages) {
            await scrollToBottom()
          }
        } else {
          console.warn('API вернул ошибку:', result.error)
        }
      } catch (error) {
        console.error('Ошибка загрузки сообщений:', error)
      }
    }
  }

  // Загрузка сообщений при смене чата
  watch(
    () => props.chat?.id,
    async (newChatId, oldChatId) => {
      // Очищаем сообщения сразу при смене чата, чтобы не показывать старый контент
      if (!newChatId || newChatId !== oldChatId) {
        messages.value = []
      }

      await loadMessages()
    },
    { immediate: true },
  )

  // ✅ Подписываемся на события синхронизации для обновления "на лету"
  onMounted(() => {
    if (typeof window !== 'undefined' && window.api?.sync?.onSyncDataUpdated) {
      unsubscribeSync = window.api.sync.onSyncDataUpdated(async () => {
        if (props.chat?.id) {
          await loadMessages()
        }
      })
    }
  })

  // Очистка Blob URL и отписка от слушателя при удалении компонента
  onBeforeUnmount(() => {
    if (unsubscribeSync) {
      unsubscribeSync()
    }

    messages.value.forEach((msg) => {
      collectBlobUrls(msg.blocks, msg.fileUrl).forEach(URL.revokeObjectURL)
    })
  })

  return { messages, messagesContainer, scrollToBottom }
}
