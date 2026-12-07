import { WebSocket, WebSocketServer } from 'ws'
import { Readable } from 'stream'
import { logDiagnostic } from '../services/diagnostics.js'

export const activePeers = new Set<WebSocket>()
export const activeDeviceSockets = new Map<string, WebSocket>()

export const outgoingPeers = new WeakSet<WebSocket>()
export const activeTransferAt = new WeakMap<WebSocket, number>()

export function recordPeerTraffic(ws: WebSocket) {
	activeTransferAt.set(ws, Date.now())
}

const incomingStreams = new Map<string, Readable>()

let onTextCallback: ((ws: WebSocket, message: any, address: string) => void | Promise<void>) | null = null
let onBinaryCallback: ((ws: WebSocket, data: Buffer) => void | Promise<void>) | null = null
let onConnectionCallback: ((ws: WebSocket) => void) | null = null

export function onTextMessage(callback: (ws: WebSocket, message: any, address: string) => void | Promise<void>) {
	onTextCallback = callback
}

export function onBinaryMessage(
	callback: (ws: WebSocket, data: Buffer) => void | Promise<void>
) {
	onBinaryCallback = callback
}

export function onConnection(callback: (ws: WebSocket) => void) {
	onConnectionCallback = callback
}

export function startWebSocketServer(port: number) {
	try {
		const wss = new WebSocketServer({ port })
		wss.on('connection', (ws, request) => setupPeerEvents(ws, request.socket.remoteAddress ?? ''))
		wss.on('error', (err: any) => {
			console.warn(`[NetworkManager] P2P сервер (порт ${port}) предупреждение:`, err.message)
		})
		return wss
	} catch (err: any) {
		console.warn(`[NetworkManager] Не удалось запустить P2P сервер на порту ${port}:`, err.message)
		return null
	}
}

export function connectToPeer(ip: string, port: number): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://${ip.includes(':') ? `[${ip}]` : ip}:${port}`, { handshakeTimeout: 5000 });
    outgoingPeers.add(ws);
    ws.once('open', () => {
      setupPeerEvents(ws, ip);
      resolve(ws);
    });
    ws.once('error', error => {
      logDiagnostic('peer.connect.failed', (error as NodeJS.ErrnoException).code ?? 'WebSocket error');
      reject(error);
    });
  });
}

function setupPeerEvents(ws: WebSocket, address: string) {
	ws.on('error', error => console.warn("[P2P]", error.message))
	activePeers.add(ws)
	logDiagnostic('peer.open')
	let responsive = true
	ws.on('pong', () => { responsive = true })
	const heartbeat = setInterval(() => {
		if (!responsive) { ws.terminate(); return }
		if (ws.readyState === WebSocket.OPEN) { responsive = false; ws.ping() }
	}, 8000)
	heartbeat.unref()
	if (onConnectionCallback) onConnectionCallback(ws)

	let textQueue = Promise.resolve()
	ws.on('message', (data, isBinary) => {
		if (isBinary) {
			const buffer = data as Buffer
			textQueue = textQueue.then(() => onBinaryCallback?.(ws, buffer)).catch(error => console.warn("[P2P]",error))
			return
		}

		try {
			const message = JSON.parse(data.toString())
			if (message && typeof message === 'object') {
				textQueue = textQueue.then(() => onTextCallback?.(ws, message, address))
					.catch(error => console.warn('[P2P]', error))
			}
		} catch {
			console.warn('[P2P] Некорректный JSON')
		}
	})

	ws.on('close', code => {
		logDiagnostic('peer.closed', String(code))
		clearInterval(heartbeat)
		activePeers.delete(ws)
		for (const [id, socket] of activeDeviceSockets.entries()) {
			if (socket === ws) activeDeviceSockets.delete(id)
		}
	})
}

export function broadcastText(payload: any) {
	const dataString = JSON.stringify(payload)
	activePeers.forEach(peer => {
		if (peer.readyState === 1) peer.send(dataString)
	})
}

export function sendTextToDevice(targetDeviceId: string, payload: any) {
	const ws = activeDeviceSockets.get(targetDeviceId)
	if (ws && ws.readyState === 1) {
    if (payload?.type !== "PEER_TRUST" && payload?.type !== "MESSAGE_TYPING") recordPeerTraffic(ws)
    ws.send(JSON.stringify(payload))
  }
}
