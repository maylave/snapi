// main/sync/discovery.ts
import dgram from 'dgram'
import os from 'os'
import { devicesRepository } from '../db/devices.repository'
import { getDeviceIdentity } from '../identity'
import { connectToDeviceWS } from './syncManager' // <-- ДОБАВЛЕНО
import { SYNC_HTTP_PORT } from './syncServer'

const DISCOVERY_PORT = 41234
const ANNOUNCE_INTERVAL_MS = 4000
const USER_ID = 'default-user'

interface AnnouncePacket {
  v: 1
  kind: 'announce'
  deviceId: string
  name: string
  deviceType: string
  httpPort: number
  userId: string
  reply?: boolean
}

let socket: dgram.Socket | null = null
let announceTimer: NodeJS.Timeout | null = null

function getInterfaceBroadcasts(): string[] {
  const nets = os.networkInterfaces()
  const broadcasts: string[] = []

  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        const addrParts = net.address.split('.').map(Number)
        const maskParts = net.netmask.split('.').map(Number)
        const broadcast = addrParts.map((p, i) => p | (~maskParts[i] & 255)).join('.')
        broadcasts.push(broadcast)
      }
    }
  }

  broadcasts.push('255.255.255.255')
  return [...new Set(broadcasts)]
}

export function startDiscovery() {
  const identity = getDeviceIdentity()
  socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })

  socket.on('error', (err) => console.error('[DISCOVERY] Ошибка сокета:', err))

  socket.on('message', (msg, rinfo) => {
    try {
      const packet: AnnouncePacket = JSON.parse(msg.toString('utf-8'))
      if (packet.kind !== 'announce' || packet.deviceId === identity.id) return

      devicesRepository.upsertFromAnnounce({
        id: packet.deviceId,
        name: packet.name,
        type: packet.deviceType as any,
        ipAddress: rinfo.address,
        httpPort: packet.httpPort,
        userId: packet.userId,
        lastSeenAt: Date.now(),
      })

      // <-- ДОБАВЛЕНО: Мгновенно подключаемся по WS к найденному устройству
      connectToDeviceWS({
        id: packet.deviceId,
        name: packet.name,
        ipAddress: rinfo.address,
        httpPort: packet.httpPort,
      })

      if (!packet.reply) {
        sendAnnounce(rinfo.address, true)
      }
    } catch (err) {
      console.warn('[DISCOVERY] Битый пакет от', rinfo.address, err)
    }
  })

  socket.bind(DISCOVERY_PORT, () => {
    socket?.setBroadcast(true)
    console.log(`[DISCOVERY] Слушаю анонсы на UDP:${DISCOVERY_PORT}`)
    sendAnnounce()
    announceTimer = setInterval(() => sendAnnounce(), ANNOUNCE_INTERVAL_MS)
  })
}

function sendAnnounce(target?: string, isReply = false) {
  if (!socket) return
  const identity = getDeviceIdentity()

  const packet: AnnouncePacket = {
    v: 1,
    kind: 'announce',
    deviceId: identity.id,
    name: identity.name,
    deviceType: identity.type,
    httpPort: SYNC_HTTP_PORT,
    userId: USER_ID,
    reply: isReply,
  }

  const buf = Buffer.from(JSON.stringify(packet), 'utf-8')

  if (target) {
    socket.send(buf, 0, buf.length, DISCOVERY_PORT, target, (err) => {
      if (err) console.warn('[DISCOVERY] Ошибка unicast-ответа:', err.message)
    })
    return
  }

  for (const broadcastAddr of getInterfaceBroadcasts()) {
    socket.send(buf, 0, buf.length, DISCOVERY_PORT, broadcastAddr, (err) => {
      if (err) console.warn(`[DISCOVERY] Ошибка broadcast на ${broadcastAddr}:`, err.message)
    })
  }
}

export function stopDiscovery() {
  if (announceTimer) clearInterval(announceTimer)
  socket?.close()
  socket = null
}
