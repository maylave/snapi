import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { ExtensionContext } from '../index.js'
import type { createMcp } from './index.js'

interface Settings {
	enabled: boolean
	hash?: string
}

function digest(token: string) {
	return createHash('sha256').update(token).digest('hex')
}

function readSettings(file: string, env: NodeJS.ProcessEnv, active: boolean): Settings {
	const token = env.SNAPI_MCP_TOKEN
	const fallback = token && /^snapi_ai_[a-f0-9]{64}$/.test(token) ? digest(token) : undefined
	if (!fs.existsSync(file)) {
		return fallback ? { enabled: true, hash: fallback } : { enabled: !token && active && env.SNAPI_AI_DEV === '1' }
	}
	const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
	if (typeof saved.enabled !== 'boolean' || (saved.hash !== undefined && !/^[a-f0-9]{64}$/.test(saved.hash))) {
		throw new Error('Invalid MCP settings')
	}
	return saved
}

export async function configureMcp(
	context: ExtensionContext,
	env: NodeJS.ProcessEnv,
	metadata: { ai: { enabled: boolean } }
) {
	const { server } = context
	const file = path.join(context.dataRoot, 'mcp.json')
	let current: ReturnType<typeof createMcp> | undefined
	let settings: Settings = { enabled: false }
	let busy = false

	async function apply(next: Settings, persist: boolean) {
		const instance = next.enabled ? (await import('./index.js')).createMcp(context, next.hash) : undefined
		if (persist) {
			fs.writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 })
			fs.renameSync(file + '.tmp', file)
		}
		current?.close()
		current = instance
		settings = next
		metadata.ai.enabled = !!instance
		if (persist) server.refreshPortConfig(metadata)
	}

	try {
		await apply(readSettings(file, env, !!context.profiles().activeId), false)
	} catch {
		console.error('[MCP] Extension disabled')
	}

	server.addRoute(async (req, res, url) => current ? current.route(req, res, url) : false)

	const status = () => ({
		enabled: !!current,
		hasToken: !!settings.hash,
		url: 'http://127.0.0.1:' + server.getActivePort() + '/mcp'
	})

	server.register('mcp:status', async () => status())
	server.register('mcp:configure', async (data, _ws, origin, address) => {
		if (!origin || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address ?? '')) {
			throw new Error('Управление MCP доступно только из локального приложения')
		}
		if (busy) throw new Error('Настройки уже меняются')
		if (typeof data?.enabled !== 'boolean' || (data.rotate !== undefined && typeof data.rotate !== 'boolean')) {
			throw new Error('Некорректные настройки MCP')
		}
		busy = true
		try {
			const token = data.rotate || (data.enabled && !settings.hash && !current)
				? 'snapi_ai_' + randomBytes(32).toString('hex')
				: undefined
			const next = { ...settings, enabled: data.enabled }
			if (token) next.hash = digest(token)
			await apply(next, true)
			return { ...status(), token }
		} finally {
			busy = false
		}
	})
}
