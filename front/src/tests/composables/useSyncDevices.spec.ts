// src/tests/composables/useSyncDevices.spec.ts
import { useSyncDevices } from '@/composables/sync/useSyncDevices'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'

// 1. Создаем ЕДИНЫЕ шпионы для уведомлений до импортов (с помощью vi.hoisted)
const mockNotifications = vi.hoisted(() => ({
  addNotification: vi.fn(() => 'mock-id'),
  removeNotification: vi.fn(),
}))

// Подменяем composable так, чтобы он всегда возвращал наши единые шпионы
vi.mock('@/composables/useNotifications', () => ({
  useNotifications: vi.fn(() => mockNotifications),
}))

// 2. Мокаем глобальный window.api
const mockGetDevices = vi.fn()
const mockTriggerNow = vi.fn()
const mockOnDevicesUpdated = vi.fn(() => vi.fn())

vi.stubGlobal('window', {
  api: {
    sync: {
      getDevices: mockGetDevices,
      triggerNow: mockTriggerNow,
      onDevicesUpdated: mockOnDevicesUpdated,
      setSendStatus: vi.fn(),
      setReceiveStatus: vi.fn(),
    },
  },
})

// Утилита для запуска composable внутри тестового Vue-компонента
function withSetup(composable: () => any) {
  let result: any
  const App = defineComponent({
    setup() {
      result = composable()
      return () => {}
    },
  })
  const wrapper = mount(App)
  return { result, wrapper }
}

describe('useSyncDevices', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetDevices.mockResolvedValue([{ id: 'dev-1', name: 'MacBook' }])
  })

  it('инициализируется и загружает устройства при монтировании', async () => {
    const { result } = withSetup(useSyncDevices)

    expect(mockOnDevicesUpdated).toHaveBeenCalled()
    expect(result.loading.value).toBe(true)

    // Ждем разрешения промисов
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(mockGetDevices).toHaveBeenCalled()
    expect(result.devices.value).toEqual([{ id: 'dev-1', name: 'MacBook' }])
    expect(result.loading.value).toBe(false)
  })

  it('успешно синхронизирует устройство и показывает уведомления', async () => {
    const { result } = withSetup(useSyncDevices)

    mockTriggerNow.mockResolvedValueOnce(true)

    const syncPromise = result.syncWithDevice('dev-1')

    expect(result.syncing.value).toBe('dev-1')

    // Проверяем вызов ЕДИНОГО шпиона
    expect(mockNotifications.addNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'sync',
        title: 'Синхронизация',
      }),
    )

    await syncPromise

    expect(mockTriggerNow).toHaveBeenCalledWith('dev-1')
    expect(mockNotifications.removeNotification).toHaveBeenCalledWith('mock-id')
    expect(mockNotifications.addNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'success',
      }),
    )
    expect(result.syncing.value).toBeNull()
  })

  it('обрабатывает ошибку синхронизации устройства', async () => {
    const { result } = withSetup(useSyncDevices)

    mockTriggerNow.mockRejectedValueOnce(new Error('Network Error'))

    await result.syncWithDevice('dev-1')

    // Проверяем вызов ЕДИНОГО шпиона при ошибке
    expect(mockNotifications.removeNotification).toHaveBeenCalledWith('mock-id')
    expect(mockNotifications.addNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
      }),
    )
    expect(result.syncing.value).toBeNull()
  })
})
