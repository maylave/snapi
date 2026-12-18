import type { ExtensionContext } from '../index.js'
import { SnapiAiDataProvider } from './AiDataProvider.js'
import { sendFile } from './files.js'
import { AiGateway } from './AiGateway.js'
import { AiTokenManager } from './AiTokenManager.js'
import { AiToolRegistry } from './AiToolRegistry.js'
import { registerAiHandlers } from './aiHandlers.js'
import { createMcpRoute } from './McpRoute.js'
import type { AiPermission } from './types.js'

export function createMcp(context: ExtensionContext, hash?: string) {
	const { server, messages, chats, profiles, switchProfile, listNodes } = context
	const registry = new AiToolRegistry()
	const gateway = new AiGateway(registry, {
		enabled: true,
		maxRequestsPerMinute: 60,
		maxAuditEntries: 1000
	})
	const tokens = new AiTokenManager()
	const agentId = 'local-ai'
	const permissions: AiPermission[] = ['plugins.system.ping']

	if (profiles().activeId) {
		permissions.push('chats.read', 'notes.read', 'notes.create')
		if (hash) permissions.push(
			'folders.read', 'folders.update', 'folders.delete',
			'chats.create', 'chats.update', 'chats.delete',
			'notes.update', 'notes.delete', 'files.write'
		)
	}
	if (hash) permissions.push('profiles.read', 'profiles.manage')

	gateway.registerAgent({
		id: agentId,
		name: 'Local AI Agent',
		permissions,
		allChats: !!hash,
		allowedChatIds: ['hello']
	})

	if (hash) {
		tokens.registerHash({ agentId, name: 'Local MCP' }, hash)
	} else {
		const { token } = tokens.createToken({ agentId, name: 'Local development', expiresInMs: 86400000 })
		console.log('[AI] Development token (do not share):', token)
	}

	const provider = new SnapiAiDataProvider(messages, () => listNodes('chat'))
	registerAiHandlers(registry, gateway, provider, {
		chats,
		sendFile: data => sendFile(context, data),
		folders: () => listNodes('folder'),
		create: (parentId, type, name) => chats.createNode(parentId, type, name),
		profiles,
		switchProfile
	}, (event, data) => server.notify(event, data))

	return {
		route: createMcpRoute(gateway, tokens),
		close: () => gateway.setEnabled(false)
	}
}
