import { randomBytes, randomUUID, createHash } from 'node:crypto'

export interface AiToken {
	id: string
	agentId: string
	name: string
	hash: string
	createdAt: number
	expiresAt: number | null
	lastUsedAt: number | null
	revoked: boolean
}

export type AiTokenInfo = Omit<AiToken, 'hash'>

export interface CreateTokenOptions {
	agentId: string
	name: string
	expiresInMs?: number
}

export interface CreatedToken {
	token: string
	info: AiTokenInfo
}

export class AiTokenManager {
	private readonly tokens = new Map<string, AiToken>()

	private readonly tokenIndex = new Map<string, string>()

	// ==========================================
	// Хеширование токена
	// ==========================================

	private hashToken(token: string): string {
		return createHash('sha256').update(token).digest('hex')
	}

	// ==========================================
	// Безопасная информация о токене
	// ==========================================

	private toInfo(token: AiToken): AiTokenInfo {
		const { hash, ...info } = token

		return info
	}

	// ==========================================
	// Создание токена
	// ==========================================

	createToken(options: CreateTokenOptions, configuredToken?: string): CreatedToken {
		if (!options.agentId.trim()) {
			throw new Error('Не указан ID агента')
		}

		if (!options.name.trim()) {
			throw new Error('Не указано название токена')
		}

		const expiresInMs = options.expiresInMs

		if (
			expiresInMs !== undefined &&
			(!Number.isSafeInteger(expiresInMs) ||
				expiresInMs <= 0 ||
				!Number.isSafeInteger(Date.now() + expiresInMs))
		) {
			throw new Error('Некорректный срок действия')
		}

		const token = configuredToken ?? `snapi_ai_${randomBytes(32).toString('hex')}`

		if (!/^snapi_ai_[a-f0-9]{64}$/.test(token)) {
			throw new Error('Invalid MCP token format')
		}

		return { token, info: this.registerHash(options, this.hashToken(token)) }
	}

	registerHash(options: CreateTokenOptions, hash: string): AiTokenInfo {
		if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error('Invalid token hash')
		const id = randomUUID()
		const { expiresInMs } = options
		const now = Date.now()

		const record: AiToken = {
			id,
			agentId: options.agentId,
			name: options.name.trim(),
			hash,
			createdAt: now,

			expiresAt: expiresInMs !== undefined ? now + expiresInMs : null,

			lastUsedAt: null,

			revoked: false
		}

		this.tokens.set(id, record)

		this.tokenIndex.set(hash, id)

		return this.toInfo(record)
	}

	// ==========================================
	// Проверка токена
	// ==========================================

	validateToken(token: string): AiTokenInfo | null {
		if (typeof token !== 'string' || !/^snapi_ai_[a-f0-9]{64}$/.test(token)) {
			return null
		}

		const hash = this.hashToken(token)

		const id = this.tokenIndex.get(hash)

		if (!id) {
			return null
		}

		const record = this.tokens.get(id)

		if (!record || record.revoked) {
			return null
		}

		if (record.expiresAt !== null && Date.now() >= record.expiresAt) {
			return null
		}

		record.lastUsedAt = Date.now()

		return this.toInfo(record)
	}

	// ==========================================
	// HTTP-авторизация
	// ==========================================

	authenticate(authorization: string | undefined): AiTokenInfo | null {
		if (!authorization) {
			return null
		}

		const value = authorization.trim()

		// Поддержка стандартной Bearer-авторизации
		const bearerMatch = /^Bearer\s+(snapi_ai_[a-f0-9]{64})$/i.exec(value)

		if (bearerMatch?.[1]) {
			return this.validateToken(bearerMatch[1])
		}

		// Поддержка прямой передачи токена (LM Studio)
		if (/^snapi_ai_[a-f0-9]{64}$/.test(value)) {
			return this.validateToken(value)
		}

		return null
	}

	// ==========================================
	// Отзыв токена
	// ==========================================

	revokeToken(id: string): boolean {
		const record = this.tokens.get(id)

		if (!record || record.revoked) {
			return false
		}

		record.revoked = true

		this.tokenIndex.delete(record.hash)

		return true
	}

	// ==========================================
	// Отзыв всех токенов агента
	// ==========================================

	revokeAgentTokens(agentId: string): number {
		let count = 0

		for (const record of this.tokens.values()) {
			if (record.agentId === agentId && this.revokeToken(record.id)) {
				count++
			}
		}

		return count
	}

	// ==========================================
	// Удаление токена
	// ==========================================

	deleteToken(id: string): boolean {
		const record = this.tokens.get(id)

		if (!record) {
			return false
		}

		this.tokenIndex.delete(record.hash)

		return this.tokens.delete(id)
	}

	// ==========================================
	// Получение информации
	// ==========================================

	getToken(id: string): AiTokenInfo | undefined {
		const record = this.tokens.get(id)

		return record ? this.toInfo(record) : undefined
	}

	getTokens(agentId?: string): AiTokenInfo[] {
		return Array.from(this.tokens.values())

			.filter(record => agentId === undefined || record.agentId === agentId)

			.map(record => this.toInfo(record))
	}

	// ==========================================
	// Очистка недействительных токенов
	// ==========================================

	cleanup(): number {
		const now = Date.now()

		let removed = 0

		for (const record of this.tokens.values()) {
			const expired = record.expiresAt !== null && now >= record.expiresAt

			if (record.revoked || expired) {
				this.deleteToken(record.id)

				removed++
			}
		}

		return removed
	}

	// ==========================================
	// Статистика
	// ==========================================

	getStatus() {
		const now = Date.now()

		const tokens = [...this.tokens.values()]

		const active = tokens.filter(
			record =>
				!record.revoked && (record.expiresAt === null || record.expiresAt > now)
		).length

		return {
			total: tokens.length,
			active,
			inactive: tokens.length - active
		}
	}
}
