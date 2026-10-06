// src/composables/sync/useSyncDevices.ts
import { useNotifications } from '@/composables/useNotifications' // Подключаем систему уведомлений
import { onBeforeUnmount, onMounted, ref } from 'vue'

export type DeviceType = 'phone' | 'pc' | 'laptop' | 'tablet' | 'other'
export type SyncStatus = 'pending' | 'allowed' | 'blocked'

export interface SyncDevice {
  id: string
  name: string
  ipAddress: string
  httpPort: number
  type: DeviceType
  userId: string
  sendStatus: SyncStatus
  receiveStatus: SyncStatus
  lastSeenAt: string | null
  lastSyncAt: string | null
  createdAt: string
  updatedAt: string
}

export function useSyncDevices() {
  const devices = ref<SyncDevice[]>([])
  const loading = ref(false)
  const syncing = ref<string | null>(null) // id устройства, для которого сейчас идёт ручной sync

  // Достаем методы уведомлений
  const { addNotification, removeNotification } = useNotifications()

  let unsubscribe: (() => void) | null = null

  async function refresh() {
    loading.value = true
    try {
      devices.value = await window.api.sync.getDevices()
    } catch (e) {
      console.error('Не удалось получить список устройств:', e)
    } finally {
      loading.value = false
    }
  }

  async function allowSend(deviceId: string) {
    await window.api.sync.setSendStatus(deviceId, 'allowed')
    await refresh()
  }

  async function blockSend(deviceId: string) {
    await window.api.sync.setSendStatus(deviceId, 'blocked')
    await refresh()
  }

  async function allowReceive(deviceId: string) {
    await window.api.sync.setReceiveStatus(deviceId, 'allowed')
    await refresh()
  }

  async function blockReceive(deviceId: string) {
    await window.api.sync.setReceiveStatus(deviceId, 'blocked')
    await refresh()
  }

  // Обновленный метод синхронизации одного устройства
  async function syncWithDevice(deviceId: string) {
    syncing.value = deviceId

    const notifId = addNotification({
      type: 'sync',
      title: 'Синхронизация',
      message: 'Идёт обмен файлами с устройством...',
      duration: 0, // Не закроется само
    })

    try {
      await window.api.sync.triggerNow(deviceId)

      removeNotification(notifId)
      addNotification({
        type: 'success',
        title: 'Завершено',
        message: 'Файлы успешно синхронизированы',
        duration: 3000,
      })
    } catch (error) {
      removeNotification(notifId)
      addNotification({
        type: 'error',
        title: 'Ошибка передачи',
        message: 'Не удалось синхронизировать устройство',
        duration: 5000,
      })
    } finally {
      syncing.value = null
      await refresh()
    }
  }

  async function syncAll() {
    syncing.value = 'all'

    const notifId = addNotification({
      type: 'sync',
      title: 'Глобальная синхронизация',
      message: 'Синхронизация со всеми устройствами...',
      duration: 0,
    })

    try {
      await window.api.sync.triggerNow()

      removeNotification(notifId)
      addNotification({
        type: 'success',
        title: 'Синхронизировано',
        message: 'Все устройства актуальны',
        duration: 3000,
      })
    } catch (error) {
      removeNotification(notifId)
      addNotification({
        type: 'error',
        title: 'Сбой синхронизации',
        message: 'Не удалось обновить все устройства',
        duration: 5000,
      })
    } finally {
      syncing.value = null
      await refresh()
    }
  }

  onMounted(() => {
    refresh()
    // Приходит из main-процесса, когда discovery нашёл устройство или синк что-то забрал
    unsubscribe = window.api.sync.onDevicesUpdated((updated) => {
      devices.value = updated as SyncDevice[]
    })
  })

  onBeforeUnmount(() => {
    unsubscribe?.()
  })

  return {
    devices,
    loading,
    syncing,
    refresh,
    allowSend,
    blockSend,
    allowReceive,
    blockReceive,
    syncWithDevice,
    syncAll,
  }
}
