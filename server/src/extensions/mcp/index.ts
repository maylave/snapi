import type { ExtensionContext } from '../index.js'
import { SnapiAiDataProvider } from './AiDataProvider.js'
import { AiGateway } from './AiGateway.js'
import { AiTokenManager } from './AiTokenManager.js'
import { AiToolRegistry } from './AiToolRegistry.js'
import { registerAiHandlers } from './aiHandlers.js'
import { createMcpRoute } from './McpRoute.js'
import type { AiPermission } from './types.js'

export function installMcp(context: ExtensionContext, token?: string) {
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
		if (token) permissions.push('folders.read', 'chats.create')
	}
	if (token) permissions.push('profiles.read', 'profiles.manage')

	gateway.registerAgent({
		id: agentId,
		name: 'Local AI Agent',
		permissions,
		allChats: !!token,
		allowedChatIds: ['hello']
	})

	const credentials = token
		? tokens.createToken({ agentId, name: 'Local MCP' }, token)
		: tokens.createToken({ agentId, name: 'Local development', expiresInMs: 86400000 })

	const provider = new SnapiAiDataProvider(messages, () => listNodes('chat'))
	registerAiHandlers(registry, gateway, provider, {
		folders: () => listNodes('folder'),
		create: (parentId, type, name) => chats.createNode(parentId, type, name),
		profiles,
		switchProfile
	}, (event, data) => server.notify(event, data))

	server.addRoute(createMcpRoute(gateway, tokens))
	if (!token) console.log('[AI] Development token (do not share):', credentials.token)
	server.notify('ai:status', {
		...gateway.getStatus(),
		tokens: tokens.getStatus(),
		endpoint: 'http://127.0.0.1:' + server.getActivePort() + '/mcp'
	})
}
