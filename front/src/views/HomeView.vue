<script lang="ts" setup>
import MenuInfo from '@/components/chat/info/MenuInfo.vue'
import SyncFileModal from '@/components/chat/info/SyncFileModal.vue'
import Background from '@/components/chat/main/ChatBackground.vue'
import chatWindow from '@/components/chat/main/ChatWindow.vue'
import Leftbar from '@/components/layout/leftbar.vue'
import Login from '@/components/login/Login.vue'
import NotificationContainer from '@/components/notification/NotificationContainer.vue'
import { useNotifications } from '@/composables/useNotifications'
import { useChatBackgroundStore } from '@/stores/chatBackground'
import { useChatStore } from '@/stores/chatStore'; // 👈 Подключаем стор чатов
import { usePinStore } from '@/stores/pinStore'
import { useLayoutStore } from '@/stores/useLayoutStore'
import type { Chat } from '@/types/message'
import { computed, onMounted, onUnmounted, ref } from 'vue'

const layout = useLayoutStore()
const bgStore = useChatBackgroundStore()
const pinStore = usePinStore()
const chatStore = useChatStore() // 👈 Инициализируем стор

// === ДАННЫЕ ЧАТОВ ===
const chats = ref<Chat[]>([])
const activeChatId = ref<string | number>('')
const activeChat = computed(() => chats.value.find((c) => c.id === activeChatId.value))

const loginComponentRef = ref<InstanceType<typeof Login> | null>(null)

// Делегируем обработку пин-кода полностью в стор
const handlePinSuccess = (code: string) => {
  const isSuccess = pinStore.handlePinSuccess(code)
  
  if (isSuccess) {
    console.log('Успешный вход / Пин-код установлен!')
  } else {
    console.log('Неверный пароль!')
    loginComponentRef.value?.resetError() 
  }
}

const handleUpdateChats = (updatedChats: Chat[]) => { chats.value = updatedChats }

const handleChatSelect = (chat: Chat) => { 
  if (activeChatId.value !== chat.id) {
    activeChatId.value = chat.id 
    chatStore.setActiveChat(chat) // 👈 Сохраняем выбор при клике
  }
}

const handleCreateChat = (chat: Chat) => { 
  if (activeChatId.value !== chat.id) {
    activeChatId.value = chat.id 
    chatStore.setActiveChat(chat) // 👈 Делаем новый чат активным и сохраняем
  }
}

const handleBgUpload = (file: File) => {
  const reader = new FileReader()
  reader.onload = (e) => bgStore.setBackgroundImage(e.target?.result as string)
  reader.readAsDataURL(file)
}

const { addNotification, removeNotification } = useNotifications()

const activeSyncNotifs = ref<Record<string, string>>({})
let unsubStart: (() => void) | null = null
let unsubEnd: (() => void) | null = null
let unsubMsg: (() => void) | null = null

onMounted(async () => {
  const startupSyncId = addNotification({
    type: 'sync',
    title: 'Подготовка рабочего пространства',
    message: 'Загрузка истории чатов...',
    duration: 0
  })

  try {
    const loadedChats = await window.api.chats.getAll()
    chats.value = loadedChats
    
    // 🌟 НОВАЯ ЛОГИКА ВЫБОРА ЧАТА ПРИ ЗАГРУЗКЕ 🌟
    if (loadedChats.length > 0) {
      // Ищем чат, который был сохранен в памяти
      const savedChat = loadedChats.find(c => String(c.id) === String(chatStore.activeChatId))
      
      if (savedChat) {
        activeChatId.value = savedChat.id
      } else {
        // Если ничего не сохранено (или чат удалили), открываем самый первый
        activeChatId.value = loadedChats[0]?.id ?? ''
        chatStore.setActiveChat(loadedChats[0]) 
      }
    }
    
    removeNotification(startupSyncId)
  } catch (e) { 
    console.error('Failed to load chats:', e) 
    removeNotification(startupSyncId)
  }
  
  bgStore.loadSaved()

  unsubStart = window.api.sync.onSyncTransferStart((data) => {
    const action = data.type === 'receive' ? 'Получение' : 'Отправка'
    const notifId = addNotification({
      type: 'sync',
      title: `${action} данных`,
      message: `Синхронизация с ${data.deviceName}...`,
      duration: 0
    })
    activeSyncNotifs.value[data.deviceName] = notifId
  })
  
  unsubEnd = window.api.sync.onSyncTransferEnd((data) => {
    const notifId = activeSyncNotifs.value[data.deviceName]
    if (notifId) {
      removeNotification(notifId)
      delete activeSyncNotifs.value[data.deviceName]
      
      if (data.success) {
        addNotification({ type: 'success', title: 'Завершено', message: `Устройство ${data.deviceName} актуально`, duration: 3000 })
      } else {
        addNotification({ type: 'error', title: 'Ошибка соединения', message: `Сбой при обмене с ${data.deviceName}`, duration: 5000 })
      }
    }
  })

  unsubMsg = window.api.sync.onMessage(({ message }) => {
    const hasFiles = message.blocks?.some(b => ['file', 'image', 'audio', 'video'].includes(b.type))
    addNotification({
      type: 'success', 
      title: 'Синхронизация',
      message: hasFiles ? 'Получены новые файлы' : 'Получены новые сообщения',
      duration: 4000
    })
  })

  window.addEventListener('mousemove', pinStore.resetInactivityTimer)
  window.addEventListener('keydown', pinStore.resetInactivityTimer)
  window.addEventListener('click', pinStore.resetInactivityTimer)
})

onUnmounted(() => {
  pinStore.stopInactivityTimer()
  
  window.removeEventListener('mousemove', pinStore.resetInactivityTimer)
  window.removeEventListener('keydown', pinStore.resetInactivityTimer)
  window.removeEventListener('click', pinStore.resetInactivityTimer)

  if (unsubStart) unsubStart()
  if (unsubEnd) unsubEnd()
  if (unsubMsg) unsubMsg()
})
</script>

<template>
  <div class="flex h-screen w-screen overflow-hidden relative bg-black text-white">
    
    <!-- ФОН -->
    <div class="fixed inset-0 z-0 transition-all duration-500 pointer-events-none" :style="bgStore.backgroundStyle">
      <Background :background="bgStore.currentBackground" />
    </div>

    <!-- ЛЕВАЯ ПАНЕЛЬ С ЧАТАМИ -->
    <div>
      <Leftbar
        :items="chats"
        :active-chat-id="activeChatId"
        :collapsed="layout.isLeftbarCollapsed"
        @update:collapsed="layout.handleLeftbarToggle"
        @select="handleChatSelect"
        @create="handleCreateChat"
        @update-chats="handleUpdateChats"
      />
    </div>

    <!-- ЦЕНТРАЛЬНАЯ ОБЛАСТЬ ЧАТА -->
    <div class="flex-1 flex min-w-0 z-10 h-full relative top-0 right-0 bottom-0 left-0 ">
      <div class="flex-1 flex flex-col overflow-hidden min-w-0 relative h-full">
        <chatWindow :chat="activeChat" />
      </div>
    </div>

    <!-- ПРАВАЯ ПАНЕЛЬ ИНФОРМАЦИИ О ЧАТЕ -->
    <aside
      class="absolute right-0 top-0 bottom-0 z-30 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
      :class="layout.isRightInfoOpen ? 'w-80' : 'w-1 translate-x-8 pointer-events-none'"
    >
      <div class="h-full flex-shrink-0">
        <MenuInfo
          @close="layout.toggleRightInfo()"
          :collapsed="!layout.isRightInfoOpen"
          @upload-background="handleBgUpload"
          :title="activeChat?.title || 'Чат'"
          :chat-id="activeChat?.id || ''"
        />
      </div>
    </aside>

    <!-- ОКНО ВВОДА ПИН-КОДА -->
    <div v-if="pinStore.isLocked">
      <Login ref="loginComponentRef" @verify="pinStore.handlePinSuccess"  />
    </div>

    <!-- КОНТЕЙНЕР УВЕДОМЛЕНИЙ -->
    <NotificationContainer />
    <SyncFileModal />
  </div>
</template> 

<style scoped>
/* Глобальные стили при необходимости */
</style>