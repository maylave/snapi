import { WsServerManager } from './wsServer.js'
import { AiGateway } from './ai/AiGateway.js'
import { AiTokenManager } from './ai/AiTokenManager.js'
import { createMcpRoute } from './ai/McpRoute.js'

class AppServer extends WsServerManager {
	// ==========================================
	// 1. ИНИЦИАЛИЗАЦИЯ AI
	// ==========================================

	public readonly aiGateway: AiGateway
	public readonly aiTokenManager: AiTokenManager

	constructor() {
		super()

		this.aiGateway = new AiGateway(this.aiTools, {
			enabled: false,
			maxRequestsPerMinute: 60,
			maxAuditEntries: 1000
		})

		this.aiTokenManager = new AiTokenManager()

		this.addRoute(createMcpRoute(this.aiGateway, this.aiTokenManager))
	}

	// ==========================================
	// 2. УНИВЕРСАЛЬНЫЕ СОСТОЯНИЯ
	// ==========================================

	notifyError(message: string, details?: any) {
		this.notify('app:error', {
			message,
			details,
			timestamp: Date.now()
		})
	}

	notifySuccess(action: string, message: string) {
		this.notify('app:success', {
			action,
			message
		})
	}

	// ==========================================
	// 3. ПРОЦЕССЫ И ЗАГРУЗКИ
	// ==========================================

	notifyLoading(
		processName: string,
		progress: number,
		status: 'started' | 'in_progress' | 'completed' | 'failed' = 'in_progress'
	) {
		this.notify('app:loading', {
			processName,
			progress,
			status
		})
	}

	notifyFileTransfer(
		fileId: string,
		fileName: string,
		progress: number,
		type: 'upload' | 'download',
		status: 'started' | 'transferring' | 'completed' | 'error' = 'transferring',
		reception?: {
			chatId?: string
			deviceId?: string
		}
	) {
		this.notify('file:transfer', {
			...reception,
			fileId,
			fileName,
			progress,
			type,
			status
		})
	}

	// ==========================================
	// 4. P2P И СИНХРОНИЗАЦИЯ УСТРОЙСТВ
	// ==========================================

	notifySync(
		entity: 'device' | 'chat' | 'messages' | 'database',
		status: 'syncing' | 'synced' | 'failed',
		meta?: any
	) {
		this.notify('app:sync', {
			entity,
			status,
			meta
		})
	}

	// ==========================================
	// 5. БИЗНЕС-ЛОГИКА
	// ==========================================

	notifyChatCreated(node: any) {
		this.notify('chat:created', {
			node
		})
	}

	notifyChatDeleted(nodeId: string) {
		this.notify('chat:deleted', {
			id: nodeId
		})
	}

	notifyNewMessage(chatId: string, message: any) {
		this.notify('message:new', {
			chatId,
			message
		})
	}

	// ==========================================
	// 6. УПРАВЛЕНИЕ AI GATEWAY
	// ==========================================

	setAiEnabled(enabled: boolean): void {
		this.aiGateway.setEnabled(enabled)

		this.notifyAiStatus()
	}

	isAiEnabled(): boolean {
		return this.aiGateway.isEnabled()
	}

	getAiStatus() {
		return {
			...this.aiGateway.getStatus(),

			tokens: this.aiTokenManager.getStatus(),

			endpoint: `http://127.0.0.1:${this.getActivePort()}/mcp`
		}
	}

	notifyAiStatus(): void {
		this.notify('ai:status', this.getAiStatus())
	}

	// ==========================================
	// 7. УВЕДОМЛЕНИЯ О ДЕЙСТВИЯХ AI
	// ==========================================

	notifyAiAction(
		agentId: string,
		action: string,
		status: 'success' | 'error'
	): void {
		this.notify('ai:action', {
			agentId,
			action,
			status,
			timestamp: Date.now()
		})
	}

	// ==========================================
	// 8. УПРАВЛЕНИЕ АГЕНТАМИ
	// ==========================================

	removeAiAgent(agentId: string): boolean {
		this.aiTokenManager.revokeAgentTokens(agentId)

		const removed = this.aiGateway.removeAgent(agentId)

		this.notifyAiStatus()

		return removed
	}
}

// ==========================================
// SINGLETON
// ==========================================

export const appServer = new AppServer()

export const aiGateway = appServer.aiGateway

export const aiTokenManager = appServer.aiTokenManager
