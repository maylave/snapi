import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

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

test('MCP settings control access and survive restarts', async t => {
	const dataRoot = mkdtempSync(join(tmpdir(), 'snapi-mcp-'))
	const handlers = new Map()
	let route
	const context = {
		dataRoot,
		profiles: () => ({ activeId: null }),
		server: {
			addRoute(value) { route = value },
			register(name, fn) { handlers.set(name, fn) },
			refreshPortConfig() {},
			notify() {},
			getActivePort: () => 3000
		}
	}
	const server = createServer(async (req, res) => {
		if (!await route(req, res, new URL(req.url, 'http://localhost'))) res.writeHead(404).end()
	})
	server.listen(0, '127.0.0.1')
	await once(server, 'listening')
	t.after(() => server.close())
	const url = 'http://127.0.0.1:' + server.address().port + '/mcp'
	const probe = async token => (await fetch(url, { headers: { Authorization: 'Bearer ' + token } })).status
	const configure = data => handlers.get('mcp:configure')(data, {}, 'tauri://localhost', '127.0.0.1')
	for (const env of [{}, { SNAPI_AI_DEV: '1' }, { SNAPI_MCP_TOKEN: 'invalid' }]) {
		assert.equal((await loadExtensions(context, env)).ai.enabled, false)
	}
	await assert.rejects(handlers.get('mcp:configure')({ enabled: true }, {}, undefined, '127.0.0.1'))
	const first = await configure({ enabled: true })
	assert.equal(await probe(first.token), 405)
	assert.ok(!readFileSync(join(dataRoot, 'mcp.json'), 'utf8').includes(first.token))
	assert.equal((await handlers.get('mcp:status')()).token, undefined)
	const next = await configure({ enabled: true, rotate: true })
	assert.equal(await probe(first.token), 401)
	assert.equal(await probe(next.token), 405)
	await configure({ enabled: false })
	assert.equal(await probe(next.token), 404)
	await loadExtensions(context, {})
	assert.equal(await probe(next.token), 404)
	await configure({ enabled: true })
	await loadExtensions(context, {})
	assert.equal(await probe(next.token), 405)
})
