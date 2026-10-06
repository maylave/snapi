// src/wsServer.ts
import { WebSocketServer, WebSocket } from 'ws'

type ApiHandler = (data: any, ws: WebSocket) => Promise<any>

// Обязательно экспортируем сам класс, чтобы от него наследоваться
export class WsServerManager {
	private wss: WebSocketServer | null = null
	private handlers = new Map<string, ApiHandler>()
	// Обрати внимание: protected, чтобы наследник тоже мог иметь доступ, если понадобится,
	// но в твоем коде достаточно private, так как мы используем this.notify
	protected clients = new Set<WebSocket>()

	start(port: number) {
		this.wss = new WebSocketServer({ port })
		console.log(`[WS Server] Базовый сервер запущен на ws://localhost:${port}`)

		this.wss.on('connection', (ws: WebSocket) => {
			this.clients.add(ws)

			ws.on('message', async (rawMessage: string) => {
				let requestId: string | null = null
				try {
					const packet = JSON.parse(rawMessage.toString())
					requestId = packet.requestId
					const { action, data } = packet

					const handler = this.handlers.get(action)
					if (!handler) {
						throw new Error(`Неизвестное действие: ${action}`)
					}

					const result = await handler(data, ws)

					ws.send(JSON.stringify({ requestId, status: 'ok', payload: result }))
				} catch (error: any) {
					console.error('[WS Server] Ошибка:', error)
					ws.send(
						JSON.stringify({
							requestId,
							status: 'error',
							message: error.message
						})
					)
				}
			})

			ws.on('close', () => {
				this.clients.delete(ws)
			})
		})
	}

	register(action: string, handler: ApiHandler) {
		this.handlers.set(action, handler)
		console.log(`[WS Server] Зарегистрировано действие: ${action}`)
	}

	notify(event: string, data: any) {
		const message = JSON.stringify({ event, data })
		for (const client of this.clients) {
			if (client.readyState === WebSocket.OPEN) {
				client.send(message)
			}
		}
	}
}

// УБИРАЕМ ЭТУ СТРОЧКУ ОТСЮДА:
// export const wsServer = new WsServerManager();
