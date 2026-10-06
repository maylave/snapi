<script lang="ts" setup>
import ChatSelectionModal from '@/components/chat/info/ChatSelectionModal.vue'
import { useSyncDevices } from '@/composables/sync/useSyncDevices.ts'
import 
import { onMounted, onUnmounted, ref } from 'vue'

const { devices, loading: devicesLoading, syncing: deviceSyncing, syncWithDevice, syncAll } = useSyncDevices()

const now = ref(Date.now())
let timeInterval: ReturnType<typeof setInterval> | null = null

// --- СОСТОЯНИЕ АККОРДЕОНА И НАСТРОЕК ---
const activeDeviceId = ref<string | null>(null)
const devicePreferences = ref<Record<string, { 
  status: 'allowed' | 'pending' | 'blocked', // <-- НОВОЕ ПОЛЕ ДОСТУПА
  mode: 'full' | 'restricted', 
  maxFileSize: number, 
  syncAllChats: boolean,
  allowedChats: string[] 
}>>({})

// --- СОСТОЯНИЕ МОДАЛКИ ВЫБОРА ЧАТОВ ---
const showChatsModal = ref(false)
const selectedDeviceForChats = ref<any>(null)

// Список реальных чатов из базы данных
const availableChats = ref<{ id: string, title: string }[]>([])

onMounted(async () => {
  try {
    const allChats = await window.api.chats.getAll() 
    
    availableChats.value = allChats.map((chat: any) => ({
      id: String(chat.id),
      title: chat.title || 'Чат без названия'
    }))
  } catch (e) {
    console.error('Не удалось загрузить список чатов:', e)
  }
  
  timeInterval = setInterval(() => { now.value = Date.now() }, 3000)
})

onUnmounted(() => {
  if (timeInterval) clearInterval(timeInterval)
})

const isDeviceOnline = (device: any) => {
  if (!device.lastSeenAt) return false
  return (now.value - new Date(device.lastSeenAt).getTime()) < 15000 
}

// 📂 Открытие/закрытие аккордеона с запросом актуальных данных из БД
const toggleDeviceSettings = async (device: any) => {
  if (activeDeviceId.value === device.id) {
    activeDeviceId.value = null
    return
  }

  activeDeviceId.value = device.id

  try {
    const freshDevice = await window.api.sync.getDevice(device.id)
    
    if (freshDevice) {
      const chatsArray = freshDevice.allowedChats 
        ? freshDevice.allowedChats.split(',').filter(Boolean).map(String) 
        : []

      devicePreferences.value[device.id] = {
        status: (freshDevice.sendStatus as 'allowed' | 'pending' | 'blocked') || 'pending',
        mode: (freshDevice.syncMode as 'full' | 'restricted') || 'restricted',
        maxFileSize: freshDevice.maxFileSize ?? 20,
        syncAllChats: Boolean(freshDevice.syncAllChats),
        allowedChats: chatsArray
      }
    } else {
      setDefaultPreferences(device.id)
    }
  } catch (e) {
    console.error('Не удалось загрузить настройки устройства из БД:', e)
    setDefaultPreferences(device.id)
  }
}

const setDefaultPreferences = (deviceId: string) => {
  if (!devicePreferences.value[deviceId]) {
    devicePreferences.value[deviceId] = {
      status: 'pending',
      mode: 'restricted',
      maxFileSize: 20,
      syncAllChats: false,
      allowedChats: []
    }
  }
}

// 💾 Сохранение настроек в базу через Electron IPC
const saveDeviceSettings = async (device: any) => {
  const prefs = devicePreferences.value[device.id]
  if (!prefs) return

  try {
    // 1. Сначала сохраняем статус доступа (разрешен/запрещен)
    if (device.sendStatus !== prefs.status) {
      await window.api.sync.setSendStatus(device.id, prefs.status)
      await window.api.sync.setReceiveStatus(device.id, prefs.status)
    }

    // 2. Затем сохраняем остальные настройки
    const allowedChatsString = prefs.allowedChats.join(',')
    const updatedDevice = await window.api.sync.updateDevicePreferences(device.id, {
      syncMode: prefs.mode,
      maxFileSize: Number(prefs.maxFileSize),
      syncAllChats: prefs.syncAllChats,
      allowedChats: allowedChatsString
    })

    if (updatedDevice && updatedDevice.id) {
      device.sendStatus = prefs.status
      device.syncMode = prefs.mode
      device.maxFileSize = prefs.maxFileSize
      device.syncAllChats = prefs.syncAllChats
      device.allowedChats = allowedChatsString

      activeDeviceId.value = null 
    }
  } catch (error) {
    console.error('Ошибка сохранения настроек:', error)
  }
}

const openChatsModal = (device: any) => {
  selectedDeviceForChats.value = device
  showChatsModal.value = true
}

const closeChatsModal = () => {
  showChatsModal.value = false
  selectedDeviceForChats.value = null
}
</script>

<template>
  <div class="relative h-full flex flex-col">
    <!-- Шапка -->
    <div class="flex items-center justify-between mb-3 px-1">
      <p class="text-[10px] font-semibold text-white/30 uppercase tracking-wider">Устройства в сети</p>
      <button @click="syncAll" :disabled="deviceSyncing === 'all'" class="text-[10px] text-sky-300 hover:text-sky-200 transition-colors">
        {{ deviceSyncing === 'all' ? 'Синхронизация…' : 'Синхр. всё' }}
      </button>
    </div>

    <!-- Список устройств -->
    <div class="flex-1 overflow-y-auto pr-1">
      <p v-if="devicesLoading" class="text-xs text-white/40 px-1">Загрузка…</p>
      <p v-else-if="!devices.length" class="text-xs text-white/40 px-1">Устройства не найдены.</p>
      
      <div v-else class="space-y-2">
        <div 
          v-for="device in devices" 
          :key="device.id" 
          class="rounded-xl bg-white/[0.02] border border-white/5 p-3 transition-all relative overflow-hidden" 
          :class="{ 'opacity-60': !isDeviceOnline(device) && activeDeviceId !== device.id }"
        >
          <!-- Шапка карточки устройства -->
          <div class="flex items-start justify-between relative z-10">
            <div>
              <p class="text-sm font-medium text-white flex items-center gap-2">
                {{ device.name }}
                <span class="w-2 h-2 rounded-full" :class="isDeviceOnline(device) ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-white/20'"></span>
                <!-- Бейдж для новых устройств -->
                <span v-if="device.sendStatus === 'pending'" class="text-[9px] font-bold bg-yellow-500/20 text-yellow-500 px-1.5 py-0.5 rounded uppercase tracking-wider">Новое</span>
              </p>
              <p class="text-[10px] text-white/40 mt-0.5">IP: {{ device.ipAddress || 'Неизвестно' }}</p>
            </div>
            
            <!-- Кнопка разворачивания аккордеона -->
            <button 
              @click="toggleDeviceSettings(device)" 
              class="p-1.5 text-white/40 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-all duration-300"
              :class="{ 'rotate-180 bg-white/10 text-white': activeDeviceId === device.id }"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
          </div>

          <!-- Кнопка Синхронизации -->
          <div class="grid transition-all duration-300 ease-in-out" :class="activeDeviceId !== device.id ? 'grid-rows-[1fr] opacity-100 mt-3' : 'grid-rows-[0fr] opacity-0 mt-0'">
            <div class="overflow-hidden">
              <button 
                @click="syncWithDevice(device.id)" 
                :disabled="device.sendStatus !== 'allowed' || !isDeviceOnline(device) || deviceSyncing === device.id" 
                class="w-full text-xs font-medium py-1.5 rounded-lg border border-sky-400/30 text-sky-400 hover:bg-sky-400/10 transition-colors disabled:opacity-30 disabled:border-white/10 disabled:text-white/40 disabled:hover:bg-transparent disabled:cursor-not-allowed"
              >
                <span v-if="device.sendStatus !== 'allowed'">Доступ запрещен</span>
                <span v-else-if="deviceSyncing === device.id">Синхронизация...</span>
                <span v-else>Синхронизировать</span>
              </button>
            </div>
          </div>

          <!-- Тело аккордеона: Настройки -->
          <div class="grid transition-all duration-300 ease-in-out" :class="activeDeviceId === device.id ? 'grid-rows-[1fr] opacity-100 mt-4' : 'grid-rows-[0fr] opacity-0 mt-0'">
            <div class="overflow-hidden">
              
              <template v-for="prefs in [devicePreferences[device.id]]" :key="device.id">
                <div v-if="prefs" class="space-y-4">
                  
                  <!-- 🌟 Статус доступа 🌟 -->
                  <div class="space-y-2">
                    <label class="text-[10px] font-semibold text-white/50 uppercase tracking-wider">Статус доступа</label>
                    <div class="grid grid-cols-2 gap-2">
                      <button @click="prefs.status = 'allowed'" class="px-2 py-1.5 text-[11px] rounded-lg border transition-all text-center font-medium" :class="prefs.status === 'allowed' ? 'bg-green-500/20 border-green-500 text-white' : 'border-white/10 text-white/40 hover:bg-white/5'">Разрешен</button>
                      <button @click="prefs.status = 'blocked'" class="px-2 py-1.5 text-[11px] rounded-lg border transition-all text-center font-medium" :class="prefs.status !== 'allowed' ? 'bg-red-500/20 border-red-500 text-white' : 'border-white/10 text-white/40 hover:bg-white/5'">Запрещен</button>
                    </div>
                  </div>

                  <!-- Режим файлов -->
                  <div class="space-y-2">
                    <label class="text-[10px] font-semibold text-white/50 uppercase tracking-wider">Режим файлов</label>
                    <div class="grid grid-cols-2 gap-2">
                      <button @click="prefs.mode = 'restricted'" class="px-2 py-1.5 text-[11px] rounded-lg border transition-all text-center font-medium" :class="prefs.mode === 'restricted' ? 'bg-sky-400/20 border-sky-400 text-white' : 'border-white/10 text-white/40 hover:bg-white/5'">С запросом</button>
                      <button @click="prefs.mode = 'full'" class="px-2 py-1.5 text-[11px] rounded-lg border transition-all text-center font-medium" :class="prefs.mode === 'full' ? 'bg-sky-400/20 border-sky-400 text-white' : 'border-white/10 text-white/40 hover:bg-white/5'">Безлимит</button>
                    </div>
                  </div>

                  <!-- Лимит размера файлов -->
                  <div class="space-y-2 transition-all" :class="prefs.mode === 'full' ? 'opacity-30 pointer-events-none' : ''">
                    <div class="flex justify-between items-center">
                      <label class="text-[10px] font-semibold text-white/50 uppercase tracking-wider">Автозагрузка до</label>
                      <span class="text-[11px] text-sky-400 font-mono">{{ prefs.maxFileSize }} МБ</span>
                    </div>
                    <input type="range" min="1" max="500" step="5" v-model.number="prefs.maxFileSize" class="w-full accent-sky-400">
                  </div>

                  <!-- Выборочная синхронизация чатов -->
                  <div class="pt-3 border-t border-white/5 space-y-2">
                    <label class="flex items-center gap-2 cursor-pointer group">
                      <input type="checkbox" v-model="prefs.syncAllChats" class="w-3.5 h-3.5 rounded accent-sky-400 bg-black border-white/20">
                      <span class="text-[11px] text-white/70 group-hover:text-white transition-colors">Синхронизировать все чаты</span>
                    </label>
                    
                    <Transition name="fade-height">
                      <div v-if="!prefs.syncAllChats" class="pt-1">
                        <button @click="openChatsModal(device)" class="w-full py-1.5 px-3 text-[11px] rounded border border-white/10 text-white/70 hover:text-white hover:bg-white/5 transition-all flex justify-between items-center">
                          <span>Выбрать чаты...</span>
                          <span class="bg-white/10 px-1.5 py-0.5 rounded text-[10px]">
                            {{ prefs.allowedChats.length }} выбрано
                          </span>
                        </button>
                      </div>
                    </Transition>
                  </div>

                  <!-- Сохранить / Отмена -->
                  <div class="flex gap-2 pt-2">
                    <button @click="toggleDeviceSettings(device)" class="flex-1 py-1.5 text-[11px] font-medium text-white/50 hover:bg-white/5 rounded-lg transition-colors">Отмена</button>
                    <button @click="saveDeviceSettings(device)" class="flex-1 py-1.5 text-[11px] font-medium bg-sky-500 text-white rounded-lg hover:brightness-110 transition-all shadow-md shadow-sky-500/20">Сохранить</button>
                  </div>

                </div>
              </template>

            </div>
          </div>
          <!-- КОНЕЦ АККОРДЕОНА -->

        </div>
      </div>
    </div>
    
    <!-- Модальное окно выбора чатов -->
    <ChatSelectionModal
      v-if="selectedDeviceForChats && devicePreferences[selectedDeviceForChats.id]"
      :show="showChatsModal"
      :device-name="selectedDeviceForChats.name"
      :available-chats="availableChats"
      v-model="devicePreferences[selectedDeviceForChats.id].allowedChats"
      @close="closeChatsModal"
    />
  </div>
</template>

<style scoped>
::-webkit-scrollbar { width: 8px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb {
  background-color: rgba(255, 255, 255, 0.15); 
  border-radius: 10px;
  border: 2px solid transparent; 
  background-clip: content-box;
}
::-webkit-scrollbar-thumb:hover { background-color: rgba(255, 255, 255, 0.3); }

input[type=range] {
  -webkit-appearance: none;
  background: transparent;
  height: 4px;
  border-radius: 4px;
  background-color: rgba(255, 255, 255, 0.1);
}
input[type=range]::-webkit-slider-thumb {
  -webkit-appearance: none;
  height: 14px;
  width: 14px;
  border-radius: 50%;
  background: #38bdf8; /* sky-400 */
  cursor: pointer;
  margin-top: -5px;
  box-shadow: 0 0 10px rgba(56, 189, 248, 0.5);
}
input[type=range]::-webkit-slider-runnable-track {
  width: 100%;
  height: 4px;
  cursor: pointer;
  border-radius: 4px;
}

.fade-height-enter-active,
.fade-height-leave-active {
  transition: all 0.3s ease;
  max-height: 40px;
  opacity: 1;
}
.fade-height-enter-from,
.fade-height-leave-to {
  max-height: 0;
  opacity: 0;
  transform: translateY(-5px);
}
</style>