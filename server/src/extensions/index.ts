import { configureMcp } from './mcp/settings.js'
import type { WsServerManager } from '../api/wsServer.js'
import type { ChatController } from '../controllers/ChatController.js'
import type { MessageController } from '../controllers/MessageController.js'
import type { profileState } from '../db/profileSession.js'

export interface ExtensionContext {
	files: typeof import('../api/fileRoutes.js').attachments
	dataRoot: string
	server: Pick<WsServerManager, 'register' | 'refreshPortConfig' | 'addRoute' | 'notify' | 'getActivePort'>
	messages: Pick<MessageController, 'loadMessagesChunk' | 'sendMessage' | 'getMessageInChat' | 'editMessage' | 'deleteMessage'>
	chats: Pick<ChatController, 'createNode' | 'updateNode' | 'moveNode' | 'deleteNode'>
	profiles: typeof profileState
	switchProfile(data: { id?: string; name?: string }): Promise<unknown>
	listNodes(type: 'chat' | 'folder'): Promise<Array<{
		id: string
		name: string
		parentId: string | null
	}>>
}

export async function loadExtensions(context: ExtensionContext, env = process.env) {
	const metadata = { ai: { enabled: false, protocolVersion: 1 } }
	await configureMcp(context, env, metadata)
	return metadata
}
