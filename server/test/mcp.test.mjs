import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { loadExtensions } from '../src/extensions/index.js'
import { AiGateway } from '../src/extensions/mcp/AiGateway.js'
import { AiTokenManager } from '../src/extensions/mcp/AiTokenManager.js'
import { AiToolRegistry } from '../src/extensions/mcp/AiToolRegistry.js'
import { registerAiHandlers } from '../src/extensions/mcp/aiHandlers.js'
import { createMcpRoute } from '../src/extensions/mcp/McpRoute.js'

test('MCP workspace and restricted chat access', async t => {
	const chats = [{ id: 'hello', name: 'Common', parentId: null }]
	const folders = []
	const registry = new AiToolRegistry()
	const aiGateway = new AiGateway(registry, { enabled: true })
	const aiTokenManager = new AiTokenManager()
	registerAiHandlers(registry, aiGateway, { getChats: async () => chats }, {
		folders: async () => folders,
		async create(parentId, type, name) {
			const node = { id: type, parentId, name }
			const target = type === 'folder' ? folders : chats
			target.push(node)
			return node
		},
		profiles: () => ({ activeId: 'one' }),
		switchProfile: async data => data
	}, () => {})
	const agentId = 'test'
	aiGateway.registerAgent({
		id: agentId, name: agentId, allowedChatIds: [], allChats: true,
		permissions: ['profiles.read', 'profiles.manage', 'folders.read', 'chats.read', 'chats.create']
	})
	const token = 'snapi_ai_' + randomBytes(32).toString('hex')
	aiTokenManager.createToken({ agentId, name: agentId }, token)
	const route = createMcpRoute(aiGateway, aiTokenManager)
	const server = createServer((req, res) => route(req, res, new URL(req.url, 'http://localhost')))
	server.listen(0, '127.0.0.1')
	await once(server, 'listening')
	t.after(() => server.close())
	const url = new URL('http://127.0.0.1:' + server.address().port + '/mcp')
	assert.equal((await fetch(url, { method: 'POST' })).status, 401)
	const client = new Client({ name: 'test', version: '1' })
	t.after(() => client.close())
	await client.connect(new StreamableHTTPClientTransport(url, {
		requestInit: { headers: { Authorization: 'Bearer ' + token } }
	}))
	const call = async (name, args = {}) => {
		const result = await client.callTool({ name, arguments: args })
		assert.ok(!result.isError, result.content[0].text)
		return JSON.parse(result.content[0].text)
	}
	assert.equal((await client.listTools()).tools.length, 7)
	assert.equal((await call('profile__list')).activeId, 'one')
	assert.deepEqual(await call('profile__create', { name: 'Two' }), { name: 'Two' })
	assert.deepEqual(await call('profile__switch', { id: 'one' }), { id: 'one' })
	await call('folder__create', { name: 'Work' })
	assert.deepEqual(await call('folder__list'), folders)
	await call('chat__create', { name: 'Tasks', parentId: 'folder' })
	assert.deepEqual(await call('chat__list'), chats)
	for (const args of [{ name: ' ' }, { name: 'Bad', parentId: 'hello' }]) {
		assert.ok((await client.callTool({ name: 'chat__create', arguments: args })).isError)
	}
	aiGateway.registerAgent({
		id: agentId, name: agentId, allowedChatIds: ['hello'], permissions: ['chats.read']
	})
	assert.deepEqual(await call('chat__list'), [chats[0]])
	assert.equal((await client.listTools()).tools.length, 1)
})

test('optional MCP installation', async () => {
	const routes = []
	const context = {
		profiles: () => ({ activeId: null }),
		server: {
			addRoute: route => routes.push(route),
			notify() {},
			getActivePort: () => 3000
		}
	}
	await loadExtensions(context, {})
	await loadExtensions(context, { SNAPI_AI_DEV: '1' })
	await loadExtensions(context, { SNAPI_MCP_TOKEN: 'invalid' })
	assert.equal(routes.length, 0)
	await loadExtensions(context, { SNAPI_MCP_TOKEN: 'snapi_ai_' + randomBytes(32).toString('hex') })
	assert.equal(routes.length, 1)
})
