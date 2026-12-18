import { randomUUID } from 'node:crypto'

import { Server } from '@modelcontextprotocol/sdk/server/index.js'

import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'

import {
	ListToolsRequestSchema,
	CallToolRequestSchema
} from '@modelcontextprotocol/sdk/types.js'

import type { HttpRoute } from '../../api/wsServer.js'
import type { AiGateway } from './AiGateway.js'
import type { AiTokenManager } from './AiTokenManager.js'

// ==========================================
// MCP ROUTE
// ==========================================

export function createMcpRoute(
	gateway: AiGateway,
	tokenManager: AiTokenManager
): HttpRoute {
	return async (req, res, url) => {
		if (url.pathname !== '/mcp') {
			return false
		}

		res.setHeader('Cache-Control', 'no-store')

		// ========================================
		// 1. ДИАГНОСТИКА ПОДКЛЮЧЕНИЯ
		// ========================================

		console.log('[MCP] Incoming request:', {
			method: req.method,
			pathname: url.pathname,
			remoteAddress: req.socket.remoteAddress,
			hasAuthorization: Boolean(req.headers.authorization),
			origin: req.headers.origin,
			host: req.headers.host,
			userAgent: req.headers['user-agent']
		})

		// ========================================
		// 2. ОБРАБОТКА ОШИБОК
		// ========================================

		const sendError = (status: number, code: number, message: string): void => {
			console.warn(`[MCP] HTTP ${status}: ${message}`)

			if (res.writableEnded) {
				return
			}

			if (!res.headersSent) {
				res.writeHead(status, {
					'Content-Type': 'application/json; charset=utf-8'
				})
			}

			res.end(
				JSON.stringify({
					jsonrpc: '2.0',
					id: null,
					error: {
						code,
						message
					}
				})
			)
		}

		// ========================================
		// 3. ПРОВЕРКА ЛОКАЛЬНОГО ПОДКЛЮЧЕНИЯ
		// ========================================

		const remoteAddress = req.socket.remoteAddress

		const isLocal =
			remoteAddress === '127.0.0.1' ||
			remoteAddress === '::1' ||
			remoteAddress === '::ffff:127.0.0.1'

		if (!isLocal) {
			sendError(403, -32000, 'Only local connections are allowed')

			return true
		}

		const host = req.headers.host ?? ''

		const allowedHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i

		if (!allowedHost.test(host)) {
			sendError(403, -32000, 'Invalid host')

			return true
		}

		const origin = req.headers.origin

		if (origin && origin !== `http://${host}`) {
			sendError(403, -32000, 'Forbidden origin')

			return true
		}

		// ========================================
		// 4. ПРОВЕРКА СОСТОЯНИЯ AI GATEWAY
		// ========================================

		if (!gateway.isEnabled()) {
			sendError(503, -32000, 'Snapi AI Gateway is disabled')

			return true
		}

		// ========================================
		// 5. АВТОРИЗАЦИЯ
		// ========================================

		const authorization = req.headers.authorization
		console.log('[MCP] Auth debug:', {
			scheme: authorization?.split(' ')[0],
			length: authorization?.length,
			parts: authorization?.split(' ').length,
			correctPrefix: authorization?.startsWith('Bearer snapi_ai_')
		})
		const token = tokenManager.authenticate(authorization)

		if (!token || !gateway.hasAgent(token.agentId)) {
			console.warn('[MCP] Authorization failed:', {
				tokenProvided: Boolean(authorization),
				tokenValid: Boolean(token),
				agentExists: token ? gateway.hasAgent(token.agentId) : false
			})

			res.setHeader('WWW-Authenticate', 'Bearer realm="Snapi"')

			sendError(401, -32000, 'Unauthorized')

			return true
		}

		const agentId = token.agentId

		console.log('[MCP] Authorized agent:', agentId)

		// ========================================
		// 6. ПРОВЕРКА HTTP-МЕТОДА
		// ========================================

		if (req.method !== 'POST') {
			res.setHeader('Allow', 'POST')

			sendError(405, -32000, 'Method not allowed')

			return true
		}

		// ========================================
		// 7. СОЗДАНИЕ MCP SERVER
		// ========================================

		const server = new Server(
			{
				name: 'snapi',
				version: '1.0.0'
			},
			{
				capabilities: {
					tools: {}
				}
			}
		)

		// chat:list -> chat__list

		const toToolName = (action: string): string => {
			return action.replace(/:/g, '__')
		}

		const getAvailableTools = () => {
			const tools = gateway.getTools(agentId)

			const names = new Set<string>()

			for (const tool of tools) {
				const name = toToolName(tool.action)

				if (!/^[a-zA-Z0-9_-]{1,128}$/.test(name) || names.has(name)) {
					throw new Error(`Invalid or duplicate tool name: ${name}`)
				}

				names.add(name)
			}

			return tools
		}

		// ========================================
		// 8. ПОЛУЧЕНИЕ СПИСКА ИНСТРУМЕНТОВ
		// ========================================

		server.setRequestHandler(
			ListToolsRequestSchema,

			async () => {
				const tools = getAvailableTools()

				console.log('[MCP] Tools requested:', {
					agentId,
					count: tools.length
				})

				return {
					tools: tools.map(tool => ({
						name: toToolName(tool.action),

						description: tool.description,
						...(tool.action.endsWith(':delete') && {
							annotations: { destructiveHint: true, readOnlyHint: false }
						}),

						inputSchema: tool.inputSchema as {
							type: 'object'
							properties?: Record<string, unknown>
							required?: string[]
						}
					}))
				}
			}
		)

		// ========================================
		// 9. ВЫПОЛНЕНИЕ ИНСТРУМЕНТА
		// ========================================

		server.setRequestHandler(
			CallToolRequestSchema,

			async request => {
				// Повторная проверка авторизации

				const currentToken = tokenManager.authenticate(
					req.headers.authorization
				)

				if (
					!currentToken ||
					currentToken.agentId !== agentId ||
					!gateway.hasAgent(agentId) ||
					!gateway.isEnabled()
				) {
					console.warn('[MCP] Tool authorization failed')

					return {
						isError: true,

						content: [
							{
								type: 'text' as const,
								text: 'Unauthorized'
							}
						]
					}
				}

				const tool = getAvailableTools().find(
					item => toToolName(item.action) === request.params.name
				)

				if (!tool) {
					console.warn('[MCP] Tool unavailable:', request.params.name)

					return {
						isError: true,

						content: [
							{
								type: 'text' as const,
								text: 'Инструмент недоступен'
							}
						]
					}
				}

				const requestId = randomUUID()

				console.log('[MCP] Tool called:', {
					requestId,
					agentId,
					action: tool.action
				})

				try {
					const result = await gateway.execute(agentId, {
						requestId,

						action: tool.action,

						data: request.params.arguments ?? {}
					})

					if (result.status === 'error') {
						console.warn('[MCP] Tool failed:', {
							requestId,
							action: tool.action
						})

						return {
							isError: true,

							content: [
								{
									type: 'text' as const,

									text: result.message ?? 'Ошибка выполнения'
								}
							]
						}
					}

					console.log('[MCP] Tool completed:', {
						requestId,
						action: tool.action
					})

					return {
						content: [
							{
								type: 'text' as const,

								text: JSON.stringify(result.payload ?? null, null, 2)
							}
						]
					}
				} catch (error: unknown) {
					console.error('[MCP] Tool execution failed:', {
						requestId,
						action: tool.action
					})

					return {
						isError: true,

						content: [
							{
								type: 'text' as const,
								text: 'Внутренняя ошибка выполнения'
							}
						]
					}
				}
			}
		)

		// ========================================
		// 10. HTTP TRANSPORT
		// ========================================

		const transport = new StreamableHTTPServerTransport({
			enableJsonResponse: true
		})
		// ========================================
		// 11. ОСВОБОЖДЕНИЕ РЕСУРСОВ
		// ========================================

		let closed = false

		const closeServer = async (): Promise<void> => {
			if (closed) {
				return
			}

			closed = true

			try {
				await server.close()
			} catch (error: unknown) {
				console.error('[MCP] Close error:', error)
			}
		}

		res.once('close', () => {
			void closeServer()
		})

		// ========================================
		// 12. ОБРАБОТКА MCP ЗАПРОСА
		// ========================================

		try {
			await server.connect(transport)

			await transport.handleRequest(req, res)
		} catch (error: unknown) {
			console.error('[MCP] Request error:', error)

			if (!res.headersSent) {
				sendError(500, -32603, 'Internal server error')
			} else if (!res.writableEnded) {
				res.end()
			}

			await closeServer()
		}

		return true
	}
}
