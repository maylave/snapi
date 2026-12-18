import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

import { WebSocketServer, WebSocket, type RawData } from 'ws'

import { AiToolRegistry } from './ai/AiToolRegistry.js'
import type { RegisterOptions } from './ai/types.js'

type ApiHandler = (data: any, ws: WebSocket) => Promise<any>

/**
 * HTTP-маршрут.
 * Возвращает true, если запрос обработан.
 */
export type HttpRoute = (
	req: http.IncomingMessage,
	res: http.ServerResponse,
	url: URL
) => Promise<boolean>

/**
 * Настройки запуска сервера.
 */
export interface WsStartOptions {
	host?: string

	/**
	 * Разрешённые Origin для браузерных клиентов.
	 * Пустой список — без проверки.
	 */
	allowedOrigins?: string[]

	/**
	 * Автоматический выбор свободного порта.
	 */
	autoPort?: boolean
}

export class WsServerManager {
	private httpServer: http.Server | null = null

	private wss: WebSocketServer | null = null

	private handlers = new Map<string, ApiHandler>()

	private routes: HttpRoute[] = []

	protected clients = new Set<WebSocket>()

	private activePort = 3000

	/**
	 * Реестр инструментов для нейросетей.
	 */
	public readonly aiTools = new AiToolRegistry()

	/**
	 * Получение активного порта.
	 */
	getActivePort(): number {
		return this.activePort
	}

	/**
	 * Сохранение конфигурации сервера.
	 */
	private savePortConfig(port: number) {
		const payload = JSON.stringify(
			{
				port,

				wsUrl: `ws://127.0.0.1:${port}`,

				httpUrl: `http://127.0.0.1:${port}`,

				ai: {
					enabled: false,
					protocolVersion: 1
				},

				pid: process.pid,

				workingDirectory: process.cwd(),

				timestamp: Date.now()
			},
			null,
			2
		)

		// AppData/Roaming/Snapi
		try {
			const appData =
				process.env.APPDATA ||
				path.join(process.env.USERPROFILE || '.', 'AppData', 'Roaming')

			const snapiDir = path.join(appData, 'Snapi')

			if (!fs.existsSync(snapiDir)) {
				fs.mkdirSync(snapiDir, {
					recursive: true
				})
			}

			fs.writeFileSync(path.join(snapiDir, 'port.json'), payload)
		} catch (error) {
			console.warn('[WS Server] Ошибка сохранения port.json:', error)
		}

		// Корень проекта
		try {
			fs.writeFileSync(path.resolve(process.cwd(), '.port.json'), payload)
		} catch (error) {
			console.warn('[WS Server] Ошибка сохранения .port.json:', error)
		}
	}

	/**
	 * Запуск HTTP и WebSocket-сервера.
	 */
	async start(
		preferredPort: number = 3000,
		{
			host = '127.0.0.1',
			allowedOrigins = [],
			autoPort = true
		}: WsStartOptions = {}
	): Promise<number> {
		if (this.httpServer?.listening) {
			return this.activePort
		}

		const isAllowed = (origin?: string) =>
			!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)

		return new Promise((resolve, reject) => {
			let currentPort = preferredPort

			const maxAttempts = autoPort ? 50 : 1

			let attempt = 0

			const tryBind = () => {
				const server = http.createServer(async (req, res) => {
					// Проверка состояния сервера
					if (req.url === '/api/health' || req.url === '/health') {
						res.setHeader('Access-Control-Allow-Origin', '*')

						res.writeHead(200, {
							'Content-Type': 'application/json'
						})

						res.end(
							JSON.stringify({
								status: 'ok',
								app: 'snapi',
								port: this.activePort
							})
						)

						return
					}

					// Проверка Origin
					const origin = req.headers.origin

					if (!isAllowed(origin)) {
						res.writeHead(403).end()
						return
					}

					// CORS
					res.setHeader('Access-Control-Allow-Origin', origin || '*')

					res.setHeader(
						'Access-Control-Allow-Methods',
						'GET, POST, PATCH, PUT, DELETE, OPTIONS'
					)

					res.setHeader(
						'Access-Control-Allow-Headers',
						'Content-Type, Authorization, X-Requested-With'
					)

					if (origin) {
						res.setHeader('Vary', 'Origin')
					}

					// Предварительный HTTP-запрос
					if (req.method === 'OPTIONS') {
						res.writeHead(204).end()
						return
					}

					// Обработка HTTP-маршрутов
					try {
						const url = new URL(
							req.url ?? '/',
							`http://127.0.0.1:${this.activePort}`
						)

						for (const route of this.routes) {
							if (await route(req, res, url)) {
								return
							}
						}

						res.writeHead(404).end()
					} catch (error) {
						console.error('[HTTP] Ошибка:', error)

						if (!res.headersSent) {
							res.writeHead(500)
						}

						if (!res.writableEnded) {
							res.end()
						}
					}
				})

				// Обработка занятого порта
				server.once('error', (err: NodeJS.ErrnoException) => {
					if (err.code === 'EADDRINUSE') {
						attempt++

						console.warn(
							`[WS Server] Порт ${currentPort} занят другим процессом.`
						)

						if (attempt < maxAttempts) {
							currentPort++

							console.log(`[WS Server] Пробуем порт ${currentPort}...`)

							tryBind()
						} else {
							reject(
								new Error(
									`[WS Server] Не удалось запустить сервер: ` +
										`порты ${preferredPort}..${currentPort} заняты`
								)
							)
						}
					} else {
						reject(err)
					}
				})

				// Запуск HTTP-сервера
				server.listen(currentPort, host, () => {
					this.httpServer = server

					const address = server.address()

					this.activePort =
						address && typeof address !== 'string' ? address.port : currentPort

					// Создание WebSocket-сервера
					this.wss = new WebSocketServer({
						server: this.httpServer,

						verifyClient: ({ origin }: { origin: string }) => isAllowed(origin)
					})

					// Подключение клиента
					this.wss.on('connection', (ws: WebSocket) => {
						this.clients.add(ws)

						// Получение запроса
						ws.on('message', async (raw: RawData) => {
							let requestId: string | null = null

							try {
								const packet = JSON.parse(raw.toString())

								if (!packet || typeof packet !== 'object') {
									throw new Error('Некорректный запрос')
								}

								requestId = packet.requestId ?? null

								const { action, data } = packet

								if (typeof action !== 'string') {
									throw new Error('Не указано действие')
								}

								// Поиск зарегистрированного обработчика
								const handler = this.handlers.get(action)

								if (!handler) {
									throw new Error(`Неизвестное действие: ${action}`)
								}

								// Выполнение обработчика
								const result = await handler(data, ws)

								// Отправка результата
								if (ws.readyState === WebSocket.OPEN) {
									ws.send(
										JSON.stringify({
											requestId,
											status: 'ok',
											payload: result
										})
									)
								}
							} catch (error: unknown) {
								console.error('[WS Server] Ошибка:', error)

								const message =
									error instanceof Error ? error.message : 'Неизвестная ошибка'

								if (ws.readyState === WebSocket.OPEN) {
									ws.send(
										JSON.stringify({
											requestId,
											status: 'error',
											message
										})
									)
								}
							}
						})

						// Отключение клиента
						ws.on('close', () => {
							this.clients.delete(ws)
						})

						// Ошибка клиента
						ws.on('error', error => {
							console.error('[WS Client] Ошибка:', error)
						})
					})

					console.log(`[WS Server] Запущен на ws://${host}:${this.activePort}`)

					console.log(
						`[AI Registry] Инструментов: ${this.aiTools.getAll().length}`
					)

					this.savePortConfig(this.activePort)

					resolve(this.activePort)
				})
			}

			tryBind()
		})
	}

	/**
	 * Регистрация универсального обработчика.
	 *
	 * Третий параметр позволяет дополнительно
	 * зарегистрировать инструмент для нейросетей.
	 */
	register(
		action: string,
		handler: ApiHandler,
		options?: RegisterOptions
	): void {
		// Обычный WebSocket-обработчик
		this.handlers.set(action, handler)

		// Регистрация инструмента для ИИ
		if (options?.ai?.enabled) {
			this.aiTools.register(action, options.ai)

			console.log(`[AI Registry] Зарегистрирован инструмент: ${action}`)
		} else {
			this.aiTools.remove(action)
		}

		console.log(`[WS Server] Зарегистрировано действие: ${action}`)
	}

	/**
	 * Удаление зарегистрированного обработчика.
	 */
	unregister(action: string): boolean {
		this.aiTools.remove(action)

		return this.handlers.delete(action)
	}

	/**
	 * Проверка существования обработчика.
	 */
	hasHandler(action: string): boolean {
		return this.handlers.has(action)
	}

	/**
	 * Получение списка зарегистрированных действий.
	 */
	getActions(): string[] {
		return Array.from(this.handlers.keys())
	}

	/**
	 * Получение списка инструментов для ИИ.
	 *
	 * Внутренний метод.
	 * Не публикует инструменты через HTTP или WebSocket.
	 */
	getAiTools() {
		return this.aiTools.getAll()
	}

	/**
	 * Добавление HTTP-маршрута.
	 */
	addRoute(route: HttpRoute): void {
		this.routes.push(route)
	}

	/**
	 * Отправка события подключённым клиентам.
	 */
	notify(event: string, data: any): void {
		const message = JSON.stringify({
			event,
			data
		})

		for (const client of this.clients) {
			if (client.readyState === WebSocket.OPEN) {
				client.send(message)
			}
		}
	}

	/**
	 * Получение количества активных клиентов.
	 */
	getClientCount(): number {
		let count = 0

		for (const client of this.clients) {
			if (client.readyState === WebSocket.OPEN) {
				count++
			}
		}

		return count
	}
}
