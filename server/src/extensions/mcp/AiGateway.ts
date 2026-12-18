import { randomUUID } from 'node:crypto'

import { Ajv, type AnySchema, type ValidateFunction } from 'ajv'

import type { AiToolRegistry } from './AiToolRegistry.js'

import type { AiAgent, AiTool, AiRequest, AiResponse } from './types.js'

// ==========================================
// ТИПЫ И ИНТЕРФЕЙСЫ
// ==========================================

export class ToolInputError extends Error {}

export interface AiExecutionContext {
	agent: AiAgent
	requestId: string
	allowedChatIds: readonly string[]

	canAccessChat: (chatId: string) => boolean
	assertChatAccess: (chatId: string) => void
}

export type AiHandler = (
	data: any,
	context: AiExecutionContext
) => Promise<unknown>

export interface AiGatewayOptions {
	enabled?: boolean
	maxRequestsPerMinute?: number
	maxAuditEntries?: number
}

export interface AiAuditEntry {
	id: string
	requestId: string
	agentId: string
	agentName: string
	action: string
	status: 'success' | 'error'
	timestamp: number
	duration: number
	message?: string
}

interface RegisteredHandler {
	tool: AiTool
	handler: AiHandler
	validator: ValidateFunction
}

// ==========================================
// AI GATEWAY
// ==========================================

export class AiGateway {
	private enabled: boolean

	private readonly registry: AiToolRegistry

	private readonly handlers = new Map<string, RegisteredHandler>()

	private readonly agents = new Map<string, AiAgent>()

	private readonly requestHistory = new Map<string, number[]>()

	private readonly auditLog: AiAuditEntry[] = []

	private readonly maxRequestsPerMinute: number

	private readonly maxAuditEntries: number

	private readonly ajv = new Ajv({
		allErrors: true,
		strict: true,
		coerceTypes: false,
		removeAdditional: false,
		useDefaults: false
	})

	constructor(registry: AiToolRegistry, options: AiGatewayOptions = {}) {
		this.registry = registry

		this.enabled = options.enabled ?? false

		this.maxRequestsPerMinute = options.maxRequestsPerMinute ?? 60

		this.maxAuditEntries = options.maxAuditEntries ?? 1000

		if (
			!Number.isSafeInteger(this.maxRequestsPerMinute) ||
			this.maxRequestsPerMinute <= 0
		) {
			throw new Error('Некорректный лимит запросов')
		}

		if (
			!Number.isSafeInteger(this.maxAuditEntries) ||
			this.maxAuditEntries < 0
		) {
			throw new Error('Некорректный размер журнала')
		}
	}

	// ==========================================
	// 1. УПРАВЛЕНИЕ ШЛЮЗОМ
	// ==========================================

	setEnabled(enabled: boolean): void {
		this.enabled = enabled

		console.log(`[AI Gateway] ${enabled ? 'Enabled' : 'Disabled'}`)
	}

	isEnabled(): boolean {
		return this.enabled
	}

	// ==========================================
	// 2. УПРАВЛЕНИЕ АГЕНТАМИ
	// ==========================================

	private cloneAgent(agent: AiAgent): AiAgent {
		return {
			...agent,
			permissions: [...agent.permissions],
			allowedChatIds: [...agent.allowedChatIds]
		}
	}

	registerAgent(agent: AiAgent): void {
		if (
			typeof agent.id !== 'string' ||
			!agent.id.trim() ||
			typeof agent.name !== 'string' ||
			!agent.name.trim() ||
			!Array.isArray(agent.permissions) ||
			!Array.isArray(agent.allowedChatIds) ||
			!agent.permissions.every(value => typeof value === 'string') ||
			!agent.allowedChatIds.every(value => typeof value === 'string')
		) {
			throw new Error('Некорректные данные агента')
		}

		this.agents.set(agent.id, this.cloneAgent(agent))

		console.log(`[AI Gateway] Agent registered: ${agent.name}`)
	}

	getAgent(agentId: string): AiAgent | undefined {
		const agent = this.agents.get(agentId)

		return agent ? this.cloneAgent(agent) : undefined
	}

	getAgents(): AiAgent[] {
		return Array.from(this.agents.values(), agent => this.cloneAgent(agent))
	}

	hasAgent(agentId: string): boolean {
		return this.agents.has(agentId)
	}

	removeAgent(agentId: string): boolean {
		this.requestHistory.delete(agentId)

		return this.agents.delete(agentId)
	}

	// ==========================================
	// 3. РЕГИСТРАЦИЯ ОБРАБОТЧИКОВ
	// ==========================================

	registerHandler(action: string, handler: AiHandler): void {
		const tool = this.registry.get(action)

		if (!tool || !tool.enabled) {
			throw new Error(`Инструмент не зарегистрирован: ${action}`)
		}

		const validator = this.ajv.compile(tool.inputSchema as AnySchema)

		this.handlers.set(action, {
			tool,
			handler,
			validator
		})

		console.log(`[AI Gateway] Handler registered: ${action}`)
	}

	unregisterHandler(action: string): boolean {
		return this.handlers.delete(action)
	}

	hasHandler(action: string): boolean {
		return this.handlers.has(action)
	}

	// ==========================================
	// 4. ПОЛУЧЕНИЕ ИНСТРУМЕНТОВ
	// ==========================================

	getTools(agentId: string): AiTool[] {
		if (!this.enabled) {
			return []
		}

		const agent = this.agents.get(agentId)

		if (!agent) {
			return []
		}

		return this.registry.getAllowed(agent.permissions).filter(tool => {
			const registered = this.handlers.get(tool.action)

			return (
				tool.enabled && registered !== undefined && registered.tool === tool
			)
		})
	}

	// ==========================================
	// 5. ПРОВЕРКА ДОСТУПА
	// ==========================================

	canAccessChat(agentId: string, chatId: string): boolean {
		if (!this.enabled) {
			return false
		}

		const agent = this.agents.get(agentId)

		if (!agent) {
			return false
		}

		return agent.allChats === true || agent.allowedChatIds.includes(chatId)
	}

	assertChatAccess(agentId: string, chatId: string): void {
		if (!this.canAccessChat(agentId, chatId)) {
			throw new Error('Нет разрешения на доступ к чату')
		}
	}

	// ==========================================
	// 6. ОГРАНИЧЕНИЕ ЗАПРОСОВ
	// ==========================================

	private checkRateLimit(agentId: string): void {
		const now = Date.now()

		const history = this.requestHistory.get(agentId) ?? []

		const recent = history.filter(timestamp => now - timestamp < 60_000)

		if (recent.length >= this.maxRequestsPerMinute) {
			throw new Error('Превышен лимит запросов')
		}

		recent.push(now)

		this.requestHistory.set(agentId, recent)
	}

	// ==========================================
	// 7. ВАЛИДАЦИЯ ДАННЫХ
	// ==========================================

	private validateData(validator: ValidateFunction, data: unknown): void {
		if (validator(data)) {
			return
		}

		const errors = validator.errors
			?.map(error => {
				const field = error.instancePath || 'data'

				return `${field}: ${error.message ?? 'invalid'}`
			})
			.join('; ')

		throw new Error(`Некорректные параметры: ${errors ?? 'unknown'}`)
	}

	// ==========================================
	// 8. ВЫПОЛНЕНИЕ ИНСТРУМЕНТА
	// ==========================================

	async execute(agentId: string, request: AiRequest): Promise<AiResponse> {
		const startedAt = Date.now()

		const requestId = request.requestId || randomUUID()

		const agent = this.getAgent(agentId)

		let status: 'success' | 'error' = 'error'

		let errorMessage: string | undefined

		try {
			// Проверка состояния шлюза

			if (!this.enabled) {
				throw new Error('AI Gateway отключён')
			}

			// Проверка агента

			if (!agent) {
				throw new Error('Агент не зарегистрирован')
			}

			// Ограничение запросов

			this.checkRateLimit(agentId)

			// Проверка действия

			if (typeof request.action !== 'string' || !request.action.trim()) {
				throw new Error('Не указано действие')
			}

			// Получение инструмента

			const tool = this.registry.get(request.action)

			if (!tool || !tool.enabled) {
				throw new Error('Инструмент недоступен')
			}

			// Проверка разрешений

			if (!agent.permissions.includes(tool.permission)) {
				throw new Error('Недостаточно разрешений')
			}

			// Получение обработчика

			const registered = this.handlers.get(request.action)

			if (!registered || registered.tool !== tool) {
				throw new Error('Обработчик инструмента недоступен')
			}

			// Получение параметров

			const data = request.data ?? {}

			// Валидация JSON Schema

			this.validateData(registered.validator, data)

			// Проверка прямого идентификатора чата

			if (typeof data === 'object' && data !== null && 'chatId' in data) {
				if (typeof data.chatId !== 'string') {
					throw new Error('Некорректный chatId')
				}

				this.assertChatAccess(agentId, data.chatId)
			}

			// Контекст выполнения

			const context: AiExecutionContext = {
				agent,

				requestId,

				allowedChatIds: [...agent.allowedChatIds],

				canAccessChat: (chatId: string) => {
					return this.canAccessChat(agentId, chatId)
				},

				assertChatAccess: (chatId: string) => {
					this.assertChatAccess(agentId, chatId)
				}
			}

			// Выполнение обработчика

			let result: unknown

			try {
				result = await registered.handler(data, context)
			} catch (error: unknown) {
				if (error instanceof ToolInputError) throw error
				console.error('[AI Gateway] Handler error:', error)

				throw new Error('Не удалось выполнить инструмент')
			}

			status = 'success'

			return {
				requestId,

				status: 'ok',

				payload: result ?? null
			}
		} catch (error: unknown) {
			errorMessage =
				error instanceof Error ? error.message : 'Неизвестная ошибка'

			return {
				requestId,

				status: 'error',

				message: errorMessage
			}
		} finally {
			this.addAuditEntry({
				id: randomUUID(),

				requestId,

				agentId,

				agentName: agent?.name ?? 'Unknown',

				action: request.action,

				status,

				timestamp: startedAt,

				duration: Date.now() - startedAt,

				...(errorMessage !== undefined ? { message: errorMessage } : {})
			})
		}
	}

	// ==========================================
	// 9. ЖУРНАЛ ДЕЙСТВИЙ
	// ==========================================

	private addAuditEntry(entry: AiAuditEntry): void {
		if (this.maxAuditEntries === 0) {
			return
		}

		this.auditLog.push(entry)

		const overflow = this.auditLog.length - this.maxAuditEntries

		if (overflow > 0) {
			this.auditLog.splice(0, overflow)
		}
	}

	getAuditLog(limit: number = 100): AiAuditEntry[] {
		if (!Number.isFinite(limit) || limit <= 0) {
			return []
		}

		const count = Math.min(Math.floor(limit), this.maxAuditEntries)

		if (count === 0) {
			return []
		}

		return this.auditLog
			.slice(-count)
			.reverse()
			.map(entry => ({
				...entry
			}))
	}

	clearAuditLog(): void {
		this.auditLog.length = 0
	}

	// ==========================================
	// 10. СОСТОЯНИЕ ШЛЮЗА
	// ==========================================

	getStatus() {
		const activeTools = this.registry
			.getAll()
			.filter(
				tool => tool.enabled && this.handlers.get(tool.action)?.tool === tool
			)

		return {
			enabled: this.enabled,

			agents: this.agents.size,

			tools: activeTools.length,

			registeredTools: this.registry.getAll().length,

			auditEntries: this.auditLog.length,

			maxRequestsPerMinute: this.maxRequestsPerMinute,

			protocolVersion: 1
		}
	}
}
