import { WsServerManager } from './wsServer.js'

class AppServer extends WsServerManager {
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
}

export const appServer = new AppServer()
