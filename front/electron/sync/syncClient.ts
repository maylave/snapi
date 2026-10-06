// main/sync/syncClient.ts
import { app, BrowserWindow, ipcMain } from 'electron'
import fssync from 'fs'
import fs from 'fs/promises'
import http from 'http'
import path from 'path'
import { devicesRepository } from '../db/devices.repository'
import type { Device } from '../db/schema'
import {
  syncQueriesRepository,
  type FullSyncMessage,
  type SyncFolderPayload,
} from '../db/syncQueries.repository'
import { getDeviceIdentity } from '../identity'

type PeerRef = Pick<Device, 'id' | 'ipAddress' | 'httpPort'>

function httpGetJson<T>(peer: PeerRef, pathname: string): Promise<T> {
  const identity = getDeviceIdentity()

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: peer.ipAddress,
        port: peer.httpPort,
        path: pathname,
        method: 'GET',
        headers: { 'x-device-id': identity.id },
        timeout: 5000,
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode} ${pathname}`))
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')))
          } catch (e) {
            reject(e)
          }
        })
      },
    )
    req.on('error', reject)
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.end()
  })
}

function httpDownloadFile(peer: PeerRef, pathname: string, destPath: string): Promise<void> {
  const identity = getDeviceIdentity()

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: peer.ipAddress,
        port: peer.httpPort,
        path: pathname,
        method: 'GET',
        headers: { 'x-device-id': identity.id },
        timeout: 30000,
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume()
          return reject(new Error(`HTTP ${res.statusCode} ${pathname}`))
        }
        const fileStream = fssync.createWriteStream(destPath)
        res.pipe(fileStream)
        fileStream.on('finish', () => fileStream.close(() => resolve()))
        fileStream.on('error', reject)
      },
    )
    req.on('error', reject)
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.end()
  })
}

function parseFileSizeMB(fileSize?: string | number | null): number {
  if (!fileSize) return 0
  const val = parseFloat(String(fileSize).trim().toUpperCase())
  if (isNaN(val)) return 0
  const str = String(fileSize).trim().toUpperCase()
  if (str.includes('GB')) return val * 1024
  if (str.includes('MB')) return val
  if (str.includes('KB')) return val / 1024
  return val / (1024 * 1024)
}

async function materializeBlockFiles(
  peer: PeerRef & { name?: string },
  message: FullSyncMessage,
): Promise<FullSyncMessage> {
  const devicePrefs = devicesRepository.getById(peer.id)
  const mode = devicePrefs?.syncMode || 'restricted'
  const limitMB = devicePrefs?.maxFileSize ?? 20
  const processedBlocks: any[] = []

  for (const block of message.blocks) {
    const anyBlock = block as any

    if (!anyBlock.fileUrl || !anyBlock.fileName) {
      processedBlocks.push(block)
      continue
    }

    const rawSize = anyBlock.fileSize
    const sizeMB = parseFileSizeMB(rawSize)
    const isUnknownSize = sizeMB === 0 && (rawSize == null || rawSize === '')

    if (mode === 'restricted' && (sizeMB > limitMB || isUnknownSize)) {
      const allWindows = BrowserWindow.getAllWindows()
      await new Promise((r) => setTimeout(r, 500))

      if (allWindows.length > 0) {
        for (const win of allWindows) {
          win.webContents.send('sync:file-prompt', {
            fileName: anyBlock.fileName,
            sizeMB: sizeMB,
            limitMB: limitMB,
            blockId: anyBlock.id,
          })
        }
      }

      const userChoice = await new Promise<'accept' | 'skip'>((resolve) => {
        ipcMain.once(`sync:file-response:${anyBlock.id}`, (_, decision) => resolve(decision))
      })

      if (userChoice === 'skip') {
        processedBlocks.push({ ...block, fileUrl: '' } as any)
        continue
      }
    }

    const uploadsDir = path.join(app.getPath('userData'), 'uploads', String(message.chatId))
    await fs.mkdir(uploadsDir, { recursive: true })

    const safeName = `${Date.now()}_${anyBlock.fileName.replace(/[^a-zA-Z0-9.-]/g, '_')}`
    const destPath = path.join(uploadsDir, safeName)

    await httpDownloadFile(
      peer,
      `/file/${encodeURIComponent(message.uid)}/${encodeURIComponent(anyBlock.id)}`,
      destPath,
    )

    processedBlocks.push({
      ...block,
      fileUrl: `app-file:///${destPath.replace(/\\/g, '/')}`,
    } as any)
  }

  return { ...message, blocks: processedBlocks }
}

export async function pullFrom(
  device: Pick<Device, 'id' | 'ipAddress' | 'httpPort' | 'lastSyncAt' | 'name'>,
): Promise<number> {
  // 1. Синхронизация папок
  try {
    const foldersPayload = await httpGetJson<SyncFolderPayload>(device, '/folders')
    syncQueriesRepository.importFolders(foldersPayload)
  } catch (error) {
    console.error(`[SYNC] Ошибка синхронизации папок:`, error)
  }

  // 2. СВЕРКА СОСТОЯНИЙ (Удаления и Обновления)
  const { state: serverState } = await httpGetJson<{ state: { uid: string; updatedAt: number }[] }>(
    device,
    '/state',
  )
  const localState = syncQueriesRepository.getState(device.id)

  const serverMap = new Map(serverState.map((s) => [s.uid, s.updatedAt]))
  const localMap = new Map(localState.map((s) => [s.uid, s.updatedAt]))

  const uidsToDelete: string[] = []
  const uidsToFetch: string[] = []

  // Ищем то, что нужно удалить (есть локально, нет на сервере)
  for (const uid of localMap.keys()) {
    if (!serverMap.has(uid)) uidsToDelete.push(uid)
  }

  // Ищем новые сообщения ИЛИ отредактированные (серверное время больше локального)
  for (const [uid, serverTime] of serverMap.entries()) {
    const localTime = localMap.get(uid)
    if (!localTime || serverTime > localTime) {
      uidsToFetch.push(uid)
    }
  }

  // Выполняем массовое удаление
  if (uidsToDelete.length > 0) {
    syncQueriesRepository.deleteUids(uidsToDelete)
  }

  // 3. Загрузка новых/обновленных данных и применение Upsert
  let pulled = 0
  for (const uid of uidsToFetch) {
    try {
      const { message } = await httpGetJson<{ message: FullSyncMessage }>(
        device,
        `/message/${encodeURIComponent(uid)}`,
      )

      const withLocalFiles = message.blocks?.length
        ? await materializeBlockFiles(device, message)
        : message

      syncQueriesRepository.upsertIncoming(withLocalFiles)
      pulled++
    } catch (err) {
      console.error(`[SYNC] Ошибка скачивания сообщения ${uid}:`, err)
    }
  }

  devicesRepository.updateLastSync(device.id)
  return pulled
}
