import { ref } from 'vue'

export type NotificationType = 'info' | 'success' | 'error' | 'loading' | 'sync' | 'upload'

export interface NotificationItem {
  id: string
  type: NotificationType
  title?: string
  message: string
  duration?: number // Время до авто-закрытия (0 - не закрывать)
}

const notifications = ref<NotificationItem[]>([])

export function useNotifications() {
  const addNotification = (notif: Omit<NotificationItem, 'id'>) => {
    const id = Date.now().toString() + Math.random().toString(36).substr(2, 5)
    notifications.value.push({ ...notif, id })

    // Автоматическое удаление, если указан duration (по умолчанию 5 секунд для обычных)
    const duration = notif.duration !== undefined ? notif.duration : 5000
    if (duration > 0) {
      setTimeout(() => {
        removeNotification(id)
      }, duration)
    }

    return id
  }

  const removeNotification = (id: string) => {
    notifications.value = notifications.value.filter((n) => n.id !== id)
  }

  return {
    notifications,
    addNotification,
    removeNotification,
  }
}
