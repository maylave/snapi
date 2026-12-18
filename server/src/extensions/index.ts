import type { WsServerManager } from '../api/wsServer.js'
import type { ChatController } from '../controllers/ChatController.js'
import type { MessageController } from '../controllers/MessageController.js'
import type { profileState } from '../db/profileSession.js'

export interface ExtensionContext {
	server: Pick<WsServerManager, 'addRoute' | 'notify' | 'getActivePort'>
	messages: Pick<MessageController, 'loadMessagesChunk' | 'sendMessage'>
	chats: Pick<ChatController, 'createNode'>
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
	const token = env.SNAPI_MCP_TOKEN
	if (!token && !(env.SNAPI_AI_DEV === '1' && context.profiles().activeId)) return metadata

	try {
		const { installMcp } = await import('./mcp/index.js')
		installMcp(context, token)
		metadata.ai.enabled = true
	} catch (error) {
		console.error('[MCP] Extension disabled', error instanceof Error ? error.message : 'Startup failed')
	}
	return metadata
}
