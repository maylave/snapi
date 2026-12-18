import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

test('MCP mutations in an isolated profile', { timeout: 30000 }, async t => {
	const cwd = mkdtempSync(join(tmpdir(), 'snapi-mutations-'))
	const token = 'snapi_ai_' + randomBytes(32).toString('hex')
	mkdirSync(join(cwd, 'Snapi'))
	writeFileSync(join(cwd, 'Snapi', 'profiles.json'), JSON.stringify({
		activeId: 'test', profiles: [{ id: 'test', name: 'Test' }]
	}))
	const entry = fileURLToPath(new URL('../src/index.ts', import.meta.url))
	const child = spawn(process.execPath, ['--import', import.meta.resolve('tsx'), entry], {
		cwd, windowsHide: true, stdio: 'ignore',
		env: { ...process.env, APPDATA: cwd, SNAPI_PORT: '0', NODE_ENV: 'development', SNAPI_MCP_TOKEN: token }
	})
	t.after(() => child.kill())
	let port
	for (let i = 0; i < 150 && !port; i++) {
		await wait(100)
		try {
			const info = JSON.parse(readFileSync(join(cwd, '.port.json'), 'utf8'))
			if (info.pid === child.pid) port = info.port
		} catch (error) {
			if (error.code !== 'ENOENT') throw error
		}
	}
	assert.ok(port, 'Test server failed to start')
	const client = new Client({ name: 'snapi-test', version: '1' })
	t.after(() => client.close())
	await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + port + '/mcp'), {
		requestInit: { headers: { Authorization: 'Bearer ' + token } }
	}))
	const call = async (name, args = {}, reject = false) => {
		const result = await client.callTool({ name, arguments: args })
		assert.equal(!!result.isError, reject, name + ': ' + result.content[0].text)
		if (!reject) return JSON.parse(result.content[0].text)
	}
	const a = await call('folder__create', { name: 'A' })
	const b = await call('folder__create', { name: 'B' })
	await call('folder__rename', { id: b.id, name: 'Nested' })
	await call('folder__move', { id: b.id, parentId: a.id })
	await call('folder__move', { id: a.id, parentId: b.id }, true)
	await call('folder__move', { id: b.id, parentId: b.id }, true)
	await call('folder__delete', { id: a.id }, true)
	assert.ok((await call('folder__list')).some(f => f.name === 'Nested' && f.parentId === a.id))
	const { id } = await call('chat__create', { name: 'Chat' })
	await call('chat__rename', { id, name: 'Updated' })
	await call('chat__move', { id, parentId: b.id })
	await call('chat__move', { id, parentId: 'hello' }, true)
	await call('folder__delete', { id, recursive: true }, true)
	assert.ok((await call('chat__list')).some(c => c.name === 'Updated' && c.parentId === b.id))
	const { noteId } = await call('notes__create', { chatId: id, content: 'Before' })
	await call('notes__edit', { chatId: 'hello', noteId, content: 'Wrong' }, true)
	await call('notes__delete', { chatId: 'hello', noteId }, true)
	await call('notes__edit', { chatId: id, noteId, content: ' ' }, true)
	await call('notes__edit', { chatId: id, noteId, content: 'After' })
	assert.equal((await call('notes__list', { chatId: id }))[0].content, 'After')
	await call('notes__delete', { chatId: id, noteId })
	assert.deepEqual(await call('notes__list', { chatId: id }), [])
	const code = '    print("ok")\n'
	await call('notes__create', { chatId: id, format: 'code', language: 'python', fileName: 'demo.py', content: code })
	await call('notes__create', { chatId: id, format: 'markdown', content: '# Snapi' })
	const python = '    def add(a, b):\n        return a + b'
	const markdown = '# Привет\nЭто мой первый Markdown файл в Snapi.'
	const mixed = 'Пример:\n```python\nprint(42)\n```'
	for (const content of [python, markdown, mixed, 'Привет, как дела?', '```js\nconsole.log(42)\n```']) {
		await call('notes__create', { chatId: id, content })
	}
	const plain = await call('notes__create', { chatId: id, content: "print('Hello, world!')", format: 'text' })
	const auto = await call('notes__list', { chatId: id })
	assert.equal(auto.find(n => n.id === plain.noteId).language, 'python')
	assert.equal(auto.find(n => n.content === python).language, 'python')
	assert.equal(auto.find(n => n.content === markdown).format, 'markdown')
	assert.equal(auto.find(n => n.content === mixed).format, 'markdown')
	assert.equal(auto.find(n => n.content === 'Привет, как дела?').format, undefined)
	assert.equal(auto.find(n => n.content === 'console.log(42)').language, 'javascript')
	const original = auto.find(n => n.content === 'Привет, как дела?')
	await call('notes__edit', { chatId: id, noteId: original.id, content: '## Обновление' })
	assert.equal((await call('notes__list', { chatId: id })).find(n => n.id === original.id).format, 'markdown')
	const send = (args, reject = false) => call('files__send', { chatId: id, ...args }, reject)
	await send({ name: '../bad.txt', text: 'blocked' }, true)
	await send({ name: 'bad.jpg', base64: '???' }, true)
	await send({ name: 'bad.txt', text: 'a', base64: 'YQ==' }, true)
	await send({ chatId: a.id, name: 'bad.txt', text: 'wrong chat' }, true)
	const base = 'http://127.0.0.1:' + port + '/files'
	const doc = await send({ name: 'документ.md', text: '# Пример' })
	assert.equal(await (await fetch(base + '/' + doc.fileId)).text(), '# Пример')
	const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
	const image = await send({ name: 'preview.png', base64: png, caption: 'Preview' })
	assert.equal(image.type, 'image')
	const download = await fetch(base + '/' + image.fileId)
	assert.equal(download.headers.get('content-type'), 'image/png')
	assert.equal(Buffer.from(await download.arrayBuffer()).toString('base64'), png)
	const audio = await send({ name: 'sample.wav', base64: 'UklGRg==' })
	assert.equal(audio.type, 'audio')
	const body = randomBytes(1024 * 1024)
	const upload = await fetch(base + '?name=sample.mp4', { method: 'POST', body })
	assert.equal(upload.status, 201)
	const video = await send({ fileId: (await upload.json()).id })
	assert.equal(video.type, 'video')
	const range = await fetch(base + '/' + video.fileId, { headers: { Range: 'bytes=0-63' } })
	assert.equal(range.status, 206)
	assert.deepEqual(Buffer.from(await range.arrayBuffer()), body.subarray(0, 64))
	const notes = await call('notes__list', { chatId: id })
	const snippet = notes.find(n => n.content === code)
	assert.equal(snippet.format, 'code')
	assert.equal(snippet.language, 'python')
	assert.equal(snippet.fileName, 'demo.py')
	const edited = '    print(42)\n'
	await call('notes__edit', { chatId: id, noteId: snippet.id, content: edited })
	assert.ok((await call('notes__list', { chatId: id })).some(n => n.content === edited))
	assert.ok(notes.some(n => n.content === '# Snapi' && n.format === 'markdown'))
	assert.ok(notes.some(n => n.content === 'Preview' && n.attachments[0].fileId === image.fileId))
	assert.ok(notes.some(n => n.attachments?.[0].fileId === video.fileId))
	await call('chat__move', { id, parentId: null })
	assert.equal((await call('chat__list')).find(c => c.id === id).parentId, null)
	await call('chat__delete', { id })
	assert.ok(!(await call('chat__list')).some(c => c.id === id))
	await call('folder__delete', { id: a.id, recursive: true })
	assert.deepEqual(await call('folder__list'), [])
})

test('editing a note preserves attachments and creation time', async () => {
	const { SnapiAiDataProvider } = await import('../src/extensions/mcp/AiDataProvider.js')
	const image = { type: 'image', fileId: 'original' }
	const content = { createdAt: 123, blocks: [{ type: 'text', text: 'Old' }, image, { type: 'text', text: 'More' }] }
	let saved
	const provider = new SnapiAiDataProvider({
		getMessageInChat: async (chatId, id) => ({ id, chatId, content: JSON.stringify(content) }),
		editMessage: async (id, value) => { saved = value }
	}, async () => [])
	await provider.editNote('chat', 'note', 'Updated')
	assert.deepEqual(saved, { createdAt: 123, blocks: [{ type: 'text', text: 'Updated' }, image] })
})
