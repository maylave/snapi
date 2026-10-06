// main/sync/syncManager.ts
import { WebSocket } from 'ws'
import { devicesRepository } from '../db/devices.repository'
import { startDiscovery, stopDiscovery } from './discovery'
import { pullFrom } from './syncClient'
import { startSyncServer } from './syncServer'

type Notify = (channel: string, payload: unknown) => void

let notifyRef: Notify | null = null
const activeSockets = new Map<string, WebSocket>()

const activePulls = new Set<string>()

export function startSyncManager(notify: Notify) {
  notifyRef = notify

  startSyncServer()
  startDiscovery()

  // При старте подключаемся ко всем разрешенным устройствам, которые помним
  const knownDevices = devicesRepository.getReceivable()
  knownDevices.forEach((device) =>
    connectToDeviceWS({
      id: device.id,
      ipAddress: device.ipAddress,
      httpPort: device.httpPort,
      name: device.name,
    }),
  )
}

// Установка постоянного WS соединения
export function connectToDeviceWS(device: {
  id: string
  ipAddress: string
  httpPort: number
  name: string
}) {
  if (activeSockets.has(device.id)) return

  console.log(`[WS-CLIENT] Подключаюсь к ${device.name} (${device.ipAddress})...`)
  const ws = new WebSocket(`ws://${device.ipAddress}:${device.httpPort}`)

  ws.on('open', () => {
    console.log(`[WS-CLIENT] ✅ Соединение с ${device.name} установлено!`)
    activeSockets.set(device.id, ws)

    // При первом коннекте забираем всё, что могли пропустить
    triggerPull(device)
  })

  ws.on('message', (data) => {
    try {
      const payload = JSON.parse(data.toString())
      if (payload.type === 'DATA_CHANGED') {
        console.log(`[WS-CLIENT] ⚡ ${device.name} прислал сигнал обновления. Скачиваем!`)
        triggerPull(device)
      }
    } catch (err) {}
  })

  ws.on('close', () => {
    activeSockets.delete(device.id)
  })

  ws.on('error', () => {
    // Ошибки соединения молча игнорируем, сработает close
  })
}

// Обертка для скачивания данных с защитой от спама
async function triggerPull(device: Pick<any, 'id' | 'ipAddress' | 'httpPort' | 'name'>) {
  if (activePulls.has(device.id)) {
    console.log(`[SYNC] Загрузка от ${device.name} уже идет. Пропускаем дублирующий сигнал...`)
    return
  }

  // Ставим флаг, что загрузка началась
  activePulls.add(device.id)

  try {
    notifyRef?.('sync:transfer-start', { deviceName: device.name, type: 'receive' })

    const fullDevice = devicesRepository.getById(device.id)
    if (!fullDevice) return

    const pulled = await pullFrom(fullDevice)

    notifyRef?.('sync:transfer-end', { deviceName: device.name, success: true })

    if (pulled > 0) {
      notifyRef?.('sync:devices', devicesRepository.getAll())
      notifyRef?.('sync:new-data', { pulled, deviceId: device.id })
    }
  } catch (error) {
    console.error(`[SYNC] Ошибка скачивания от ${device.name}:`, error)
    notifyRef?.('sync:transfer-end', { deviceName: device.name, success: false })
  } finally {
    activePulls.delete(device.id)
  }
}

export function stopSyncManager() {
  stopDiscovery()
  activeSockets.forEach((ws) => ws.close())
  activeSockets.clear()
}

// Ручная синхронизация из интерфейса
export async function syncNow(deviceId?: string): Promise<Record<string, number>> {
  const targets = deviceId
    ? [devicesRepository.getById(deviceId)].filter((d): d is NonNullable<typeof d> => !!d)
    : devicesRepository.getReceivable()

  const results: Record<string, number> = {}

  for (const device of targets) {
    // Защита и для ручного запуска
    if (activePulls.has(device.id)) {
      results[device.id] = 0
      continue
    }

    activePulls.add(device.id)

    try {
      notifyRef?.('sync:transfer-start', { deviceName: device.name, type: 'receive' })

      results[device.id] = await pullFrom(device)

      notifyRef?.('sync:transfer-end', { deviceName: device.name, success: true })
    } catch {
      results[device.id] = -1
      notifyRef?.('sync:transfer-end', { deviceName: device.name, success: false })
    } finally {
      activePulls.delete(device.id)
    }
  }

  notifyRef?.('sync:devices', devicesRepository.getAll())
  return results
}
