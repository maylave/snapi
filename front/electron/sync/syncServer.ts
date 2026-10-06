// main/sync/syncServer.ts
import fs from 'fs'
import http from 'http'
import { URL } from 'url'
import { WebSocket, WebSocketServer } from 'ws'
import { devicesRepository } from '../db/devices.repository'
import { syncQueriesRepository } from '../db/syncQueries.repository'
import { getDeviceIdentity } from '../identity'

export const SYNC_HTTP_PORT = 45454

const activeWsClients = new Set<WebSocket>()

function checkSendAllowed(deviceId: string | undefined): boolean {
  if (!deviceId) return false
  return devicesRepository.getById(deviceId)?.sendStatus === 'allowed'
}

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  const json = JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(json)
}

export function startSyncServer() {
  const identity = getDeviceIdentity()

  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url ?? '/', `http://localhost:${SYNC_HTTP_PORT}`)
      const requesterId = req.headers['x-device-id'] as string | undefined

      if (req.method === 'GET' && url.pathname === '/ping') {
        return sendJson(res, 200, {
          deviceId: identity.id,
          name: identity.name,
          type: identity.type,
        })
      }

      if (!checkSendAllowed(requesterId)) {
        return sendJson(res, 403, { error: 'forbidden', reason: 'send-not-allowed' })
      }

      // 1. СЛЕПОК СОСТОЯНИЯ (Для сверки удалений и редактирований)
      if (req.method === 'GET' && url.pathname === '/state') {
        const state = syncQueriesRepository.getState(requesterId)
        return sendJson(res, 200, { state })
      }

      // 2. ОТДАЧА СООБЩЕНИЯ
      if (req.method === 'GET' && url.pathname.startsWith('/message/')) {
        const uid = decodeURIComponent(url.pathname.slice('/message/'.length))
        const message = syncQueriesRepository.getFullByUid(uid, requesterId)
        if (!message) return sendJson(res, 404, { error: 'not-found' })
        return sendJson(res, 200, { message })
      }

      // 3. ОТДАЧА ФАЙЛА
      if (req.method === 'GET' && url.pathname.startsWith('/file/')) {
        const [, , uid, blockId] = url.pathname.split('/')
        const filePath = syncQueriesRepository.getBlockFilePath(
          decodeURIComponent(uid),
          decodeURIComponent(blockId),
          requesterId,
        )

        if (!filePath || !fs.existsSync(filePath)) {
          return sendJson(res, 404, { error: 'not-found' })
        }

        res.writeHead(200, { 'Content-Type': 'application/octet-stream' })
        fs.createReadStream(filePath).pipe(res)
        return
      }

      // 4. ОТДАЧА СТРУКТУРЫ ПАПОК
      if (req.method === 'GET' && url.pathname === '/folders') {
        const foldersPayload = syncQueriesRepository.exportFolders(requesterId)
        return sendJson(res, 200, foldersPayload)
      }

      sendJson(res, 404, { error: 'not-found' })
    } catch (error) {
      console.error('[SYNC-SERVER] Ошибка обработки запроса:', error)
      sendJson(res, 500, { error: 'internal', message: String(error) })
    }
  })

  // === ВЕБСОКЕТЫ ===
  const wss = new WebSocketServer({ server })

  wss.on('connection', (ws, req) => {
    const ip = req.socket.remoteAddress
    activeWsClients.add(ws)

    ws.on('message', (data) => {
      try {
        const payload = JSON.parse(data.toString())
        if (payload.type === 'DATA_CHANGED') {
          console.log(`[WS-SERVER] Сигнал о новых данных от: ${payload.deviceId}`)
        }
      } catch (err) {}
    })

    ws.on('close', () => {
      activeWsClients.delete(ws)
    })
  })

  server.listen(SYNC_HTTP_PORT, () => {
    console.log(`[SYNC-SERVER] HTTP и WS активны на TCP:${SYNC_HTTP_PORT}`)
  })

  return server
}

export function broadcastDataChanged() {
  const identity = getDeviceIdentity()
  const msg = JSON.stringify({ type: 'DATA_CHANGED', deviceId: identity.id })
  for (const client of activeWsClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg)
    }
  }
}
