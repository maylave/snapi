<script lang="ts" setup>
import Header from '@/components/chat/Header.vue'
import Slider from '@/components/SliderTrack/Slider.vue'
import { useChat } from '@/composables/useChat'
import type { Chat } from '@/types/message'
import { computed, ref } from 'vue'
import ChatInputBar from './ChatInputBar.vue'
import ChatMessages from './ChatMessages.vue'

const props = defineProps<{
  chat?: Chat
}>()

// Деструктурируем возвращаемый объект
const { 
  historyGroups, 
  messages, 
  newMessage, 
  isRecording, 
  deleteMessage, 
  toggleMessageLabel, 
  sendMessage, 
  toggleVoiceRecording, 
  scrollToMessage 
} = useChat(props)

// Ref для контейнера скролла
const scrollContainerRef = ref<HTMLElement | null>(null)

// --- ЛОГИКА ПОИСКА ---
const currentSearchQuery = ref('')

// Функция-обработчик, которая ловит текст из шапки
const handleSearch = (query: string) => {
  currentSearchQuery.value = query
}

// Умный массив: если есть текст поиска — фильтрует, иначе отдает все сообщения
// Умный массив: если есть текст поиска — фильтрует, иначе отдает все сообщения
const filteredMessages = computed(() => {
  const query = currentSearchQuery.value.trim().toLowerCase()
  if (!query) return messages.value

  return messages.value.filter((msg) => {
    if (!msg.blocks) return false
    
    // Проверяем все блоки сообщения (текст, код, названия прикрепленных файлов)
    return msg.blocks.some((block: any) => {
      // Игнорируем строгие типы с помощью any, чтобы спокойно забрать нужное поле
      const textToSearch = block.content || block.textContent || block.fileName || ''
      return typeof textToSearch === 'string' && textToSearch.toLowerCase().includes(query)
    })
  })
})
// ----------------------

// Обработчик клика по истории
const handleHistorySelect = (messageId: number | string) => {
  scrollToMessage(messageId, scrollContainerRef.value)
}
</script>

<template>
  <div class="h-full w-full flex flex-col relative min-h-0">
    
    <div class="absolute inset-x-0 top-0 flex justify-center pt-4 z-20 pointer-events-none">
      <!-- 🌟 Ловим событие @search из шапки -->
      <Header
        :title="props.chat?.title || 'Выберите чат'"
        @search="handleSearch"
        class="w-full max-w-[min(64rem,calc(100%-2rem))] rounded-4xl pointer-events-auto"
      />
    </div>

    <Slider 
      :groups="historyGroups" 
      @select="handleHistorySelect"
    />
    
    <div 
      ref="scrollContainerRef" 
      class="flex-1 overflow-y-auto relative z-10 min-h-0 px-20 pb-32 pt-24"
    >
      <!-- 🌟 Отдаем в ленту ОТФИЛЬТРОВАННЫЙ массив -->
      <ChatMessages 
        :messages="filteredMessages" 
        @delete-message="deleteMessage" 
        @toggle-label="toggleMessageLabel"
      />

      <!-- Заглушка, если по поисковому запросу ничего не нашлось -->
      <div 
        v-if="filteredMessages.length === 0 && currentSearchQuery" 
        class="flex flex-col items-center justify-center h-full text-slate-500/50 pt-20"
      >
        <svg class="w-12 h-12 mb-3 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <span class="text-sm font-medium">По запросу «{{ currentSearchQuery }}» ничего не найдено</span>
      </div>
    </div>

    <ChatInputBar
      v-model:message="newMessage"
      :is-recording="isRecording"
      @send="sendMessage"
      @toggle-voice="toggleVoiceRecording"
    />
  </div>
</template>

<style>
@keyframes gradient-rotate {
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
}
@keyframes pulse-glow {
  0%, 100% { box-shadow: 0 0 0 0 rgba(172, 172, 172, 0.4); }
  50% { box-shadow: 0 0 0 8px rgba(141, 158, 165, 0.2); }
}

/* Подсветка сообщения при переходе */
.highlight-message {
  animation: highlight-pulse 2s ease-out;
}

@keyframes highlight-pulse {
  0%, 100% { background-color: transparent; }
  50% { background-color: rgba(56, 189, 248, 0.1); }
}
</style>

<style scoped>
input::placeholder { opacity: 0.7; }
::-webkit-scrollbar { width: 6px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.1); border-radius: 3px; }
::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.2); }
</style>