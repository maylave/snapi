import { spawn } from 'node:child_process'

import fs from 'node:fs'

import path from 'node:path'

import { randomUUID } from 'node:crypto'

import { isIP } from 'node:net'

import { hostname } from 'node:os'

import { registerHistorySearch } from './network/historySearch.js'

import { invitePeerToGroups } from './network/groupChats.js'

import { peerAccess } from './network/peerAccess.js'

import { eq } from 'drizzle-orm'

import {
	Discovery,
	listNearbyDevices,
	searchForDevices
} from './network/DeviceDiscoverer.js'

import { db, databasePath } from './db/db.js'

import {
	activeProfileId,
	assignLegacyName,
	prepareProfileSwitch,
	profileState
} from './db/profileSession.js'

import { usersTable, nodes } from './db/sqema.js'

import {
	startWebSocketServer,
	onTextMessage,
	onConnection,
	activeDeviceSockets,
	outgoingPeers,
	connectToPeer,
	recordPeerTraffic,
	onBinaryMessage
} from './network/NetworkManager.js'

import { attachmentNegotiation } from './network/FileManager.js'

import { handleTextPacket, handleBinaryPacket } from './network/handlers.js'

import { appServer } from './api/AppServer.js'

import { registerAiHandlers } from './api/ai/aiHandlers.js'

import { SnapiAiDataProvider } from './api/ai/AiDataProvider.js'

import { fileRoutes } from './api/fileRoutes.js'

import { pluginRoutes } from './api/pluginRoutes.js'

import { registerChatHandlers } from './api/chatHandlers.js'

import { registerMessageHandlers } from './api/messageHanglers.js'

import {
	registerDeviceHandlers,
	requestDeviceHistory
} from './api/deviceHandlers.js'

import { registerNotificationHandlers } from './api/notificationHandlers.js'

import { androidNotificationRoute } from './api/androidNotificationRoute.js'

import { notificationService } from './services/NotificationService.js'

import { UserController } from './controllers/UserController.js'

import { MessageController } from './controllers/MessageController.js'

import { ChatController } from './controllers/ChatController.js'

import { UserDbService } from './repositories/DeviceDiscoverer.js'

import { MessageDbService } from './repositories/MessageRepository.js'

export async function startApp() {
	const identityPath = path.join(path.dirname(databasePath), 'device-id')

	try {
		fs.writeFileSync(identityPath, randomUUID(), { flag: 'wx' })
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
	}

	const myDeviceId = fs.readFileSync(identityPath, 'utf8').trim()

	const accountId = myDeviceId

	const username =
		'snapi-' + myDeviceId.replace(/-/g, '').slice(0, 12).toLowerCase()

	await db

		.insert(usersTable)

		.values({ name: hostname(), accountId })

		.onConflictDoNothing()

	const [profile] = await db

		.select()

		.from(usersTable)

		.where(eq(usersTable.accountId, accountId))

	assignLegacyName(profile?.name ?? hostname())

	const userName =
		profileState().profiles.find(item => item.id === activeProfileId)?.name ??
		hostname()

	// Общий чат доступен при первом запуске и имеет одинаковый ID на устройствах.

	await db

		.insert(nodes)

		.values({ id: 'hello', type: 'chat', name: 'Общий чат' })

		.onConflictDoNothing()

	// Контроллеры

	const userController = new UserController(new UserDbService(), accountId)

	const messageController = new MessageController(
		myDeviceId,

		userController,

		new MessageDbService()
	)

	const chatController = new ChatController(myDeviceId, userController)

	// AI: используем существующее хранилище активного профиля.

	const aiProvider = new SnapiAiDataProvider(messageController, async () => {
		if (!activeProfileId) return []

		return await db

			.select({ id: nodes.id, name: nodes.name, parentId: nodes.parentId })

			.from(nodes)

			.where(eq(nodes.type, 'chat'))
	})

	let peerPort: number | undefined

	const endpointFile = path.join(
		path.dirname(databasePath),

		'trusted-peer-endpoints.json'
	)

	type Endpoint = { ip: string; port: number }

	const remembered = new Map<string, Endpoint>()

	try {
		const saved = JSON.parse(fs.readFileSync(endpointFile, 'utf8'))

		for (const [id, entry] of Object.entries(saved) as [string, Endpoint][]) {
			if (
				entry &&
				isIP(entry.ip) &&
				Number.isInteger(entry.port) &&
				entry.port > 0 &&
				entry.port <= 65535
			) {
				remembered.set(id, entry)
			}
		}
	} catch {}

	function saveEndpoints() {
		try {
			fs.writeFileSync(
				endpointFile + '.tmp',

				JSON.stringify(Object.fromEntries(remembered))
			)

			fs.renameSync(endpointFile + '.tmp', endpointFile)
		} catch (error) {
			console.warn('[P2P] Не удалось сохранить адреса устройств:', error)
		}
	}

	const announcedEndpoint = new WeakMap<object, Endpoint>()

	const remoteTrust = new WeakSet<object>()

	const historyRequested = new WeakSet<object>()

	async function rememberIfMutual(ws: object, id: string) {
		const endpoint = announcedEndpoint.get(ws)

		if (
			!remoteTrust.has(ws) ||
			!(await userController.isDeviceTrusted(id)) ||
			activeDeviceSockets.get(id) !== ws
		)
			return

		if (!historyRequested.has(ws)) {
			historyRequested.add(ws)

			invitePeerToGroups(myDeviceId, id)

			requestDeviceHistory(id)
		}

		if (!endpoint) return

		const previous = remembered.get(id)

		if (previous?.ip === endpoint.ip && previous.port === endpoint.port) return

		remembered.set(id, endpoint)

		saveEndpoints()
	}

	function onTrustChange(id: string, trusted: boolean) {
		const ws = activeDeviceSockets.get(id)

		if (!trusted && remembered.delete(id)) saveEndpoints()

		if (!ws || ws.readyState !== ws.OPEN) return

		ws.send(JSON.stringify({ type: 'PEER_TRUST', trusted }))

		if (trusted) void rememberIfMutual(ws, id)
	}

	const pendingReconnects = new Set<string>()

	const lastReconnect = new Map<string, number>()

	const reconnectTimer = setInterval(async () => {
		for (const [id, endpoint] of remembered) {
			if (activeDeviceSockets.has(id) || pendingReconnects.has(id)) continue

			const now = Date.now()

			if (
				now - (lastReconnect.get(id) ?? (myDeviceId < id ? 0 : now - 6000)) <
				(myDeviceId < id ? 6000 : 18000)
			) {
				if (!lastReconnect.has(id)) lastReconnect.set(id, now)

				continue
			}

			lastReconnect.set(id, now)

			pendingReconnects.add(id)

			try {
				if (await userController.isDeviceTrusted(id))
					await connectToPeer(endpoint.ip, endpoint.port)
			} catch {
			} finally {
				pendingReconnects.delete(id)
			}
		}
	}, 6000)

	reconnectTimer.unref()

	const peerIds = new WeakMap<object, string>()

	const peerHostnames = new Map<string, string>()

	const getDeviceHostname = (id: string) =>
		peerHostnames.get(id) ??
		listNearbyDevices().find(device => device.deviceId === id)?.hostname

	onConnection(ws => {
		ws.on('close', () => {
			if (historyRequested.has(ws)) searchForDevices()
		})

		ws.send(
			JSON.stringify({
				type: 'AUTH',

				deviceId: myDeviceId,

				name: userName,

				hostname: hostname(),

				port: peerPort,

				attachmentOffers: true
			})
		)
	})

	onTextMessage(async (ws, msg, address) => {
		try {
			if (msg.type === 'AUTH') {
				if (
					peerIds.has(ws) ||
					typeof msg.deviceId !== 'string' ||
					!/^[0-9a-f-]{36}$/i.test(msg.deviceId) ||
					msg.deviceId === myDeviceId
				)
					return

				const peerId = msg.deviceId

				peerIds.set(ws, peerId)

				if (msg.attachmentOffers === true) attachmentNegotiation.add(ws)

				const remoteHostname =
					typeof msg.hostname === 'string'
						? msg.hostname.trim().slice(0, 120)
						: ''

				if (remoteHostname) peerHostnames.set(peerId, remoteHostname)

				const name =
					typeof msg.name === 'string' ? msg.name.trim().slice(0, 120) : peerId

				await db

					.insert(usersTable)

					.values({ name: name || peerId, accountId: peerId })

					.onConflictDoNothing()

				const ip = address.replace(/^::ffff:/, '')

				const port = msg.port

				if (isIP(ip) && Number.isInteger(port) && port > 0 && port <= 65535)
					announcedEndpoint.set(ws, { ip, port })

				const device = await userController.handleDiscoveredDevice(
					peerId,

					peerId,

					ip
				)

				if (ws.readyState === ws.OPEN) {
					const existing = activeDeviceSockets.get(peerId)

					if (
						existing &&
						existing !== ws &&
						existing.readyState === existing.OPEN
					) {
						const preferred = outgoingPeers.has(ws) === myDeviceId < peerId

						if (
							!preferred ||
							outgoingPeers.has(existing) === outgoingPeers.has(ws)
						) {
							ws.close()

							return
						}

						existing.close()
					}

					activeDeviceSockets.set(peerId, ws)

					ws.send(
						JSON.stringify({
							type: 'PEER_TRUST',

							trusted: device?.status === 'trusted'
						})
					)

					if (
						device?.status === 'trusted' &&
						peerAccess(peerId).chatId?.startsWith('contact-')
					) {
						ws.send(JSON.stringify({ type: 'PEER_INVITE', contact: true }))
					}
				}

				return
			}

			const peerId = peerIds.get(ws)

			if (!peerId || activeDeviceSockets.get(peerId) !== ws) return

			if (msg.type === 'PEER_INVITE') {
				const device = (await userController.listDevices()).find(
					item => item.deviceId === peerId
				)

				if (
					!device ||
					device.status === 'blocked' ||
					(device.status === 'trusted' && peerAccess(peerId).mode !== 'none')
				)
					return

				const [profile] = await db

					.select()

					.from(usersTable)

					.where(eq(usersTable.accountId, peerId))

				appServer.notify('device:invitation', {
					device: { ...device, hostname: profile?.name },

					contact: msg.contact === true
				})

				return
			}

			if (msg.type === 'PEER_TRUST') {
				if (msg.trusted === true) {
					remoteTrust.add(ws)

					await rememberIfMutual(ws, peerId)
				} else {
					remoteTrust.delete(ws)

					if (remembered.delete(peerId)) saveEndpoints()
				}

				return
			}

			if (
				!remoteTrust.has(ws) ||
				!(await userController.isDeviceTrusted(peerId))
			)
				return

			if (
				![
					'MESSAGE_TYPING',

					'FILE_OFFER',

					'FILE_DECISION',

					'FILE_RECEIPT'
				].includes(msg.type)
			)
				recordPeerTraffic(ws)

			await handleTextPacket(
				ws,

				{ ...msg, senderDeviceId: peerId },

				messageController,

				chatController,

				getDeviceHostname
			)
		} catch (error) {
			console.warn('[P2P] Не удалось обработать пакет:', error)
		}
	})

	onBinaryMessage(async (ws, buf) => {
		const peerId = peerIds.get(ws)

		if (
			peerId &&
			remoteTrust.has(ws) &&
			activeDeviceSockets.get(peerId) === ws &&
			(await userController.isDeviceTrusted(peerId))
		) {
			recordPeerTraffic(ws)

			await handleBinaryPacket(ws, buf, peerId, myDeviceId).catch(error =>
				console.warn('[P2P]', error)
			)
		}
	})

	const peerPortFile = path.join(path.dirname(databasePath), 'peer-port')

	let previousPort = 0

	try {
		const saved = Number(fs.readFileSync(peerPortFile, 'utf8'))

		if (Number.isInteger(saved) && saved > 0 && saved <= 65535)
			previousPort = saved
	} catch {}

	function listenForPeers(port: number): void {
		const peerServer = startWebSocketServer(port)

		if (port) peerServer?.once('error', () => listenForPeers(0))

		peerServer?.once('listening', () => {
			const address = peerServer.address()

			if (address && typeof address === 'object') {
				peerPort = address.port

				try {
					fs.writeFileSync(peerPortFile, String(peerPort))
				} catch {}

				console.log('[P2P] Порт для подключения: ' + peerPort)

				const stopDiscovery = Discovery(myDeviceId, peerPort, username)

				peerServer.once('close', stopDiscovery)
			}
		})
	}

	if (activeProfileId) listenForPeers(previousPort)

	// Регистрация хендлеров для UI

	registerChatHandlers(chatController, userController, myDeviceId)

	registerMessageHandlers(messageController)

	registerHistorySearch(userController)

	registerDeviceHandlers(
		userController,

		() => peerPort,

		onTrustChange,

		myDeviceId,

		async (id, peerId) => {
			const [profile] = await db

				.select()

				.from(usersTable)

				.where(eq(usersTable.accountId, peerId))

			const [node] = await db

				.insert(nodes)

				.values({
					id,

					type: 'chat',

					name: profile?.name || 'Контакт ' + peerId.slice(-6)
				})

				.onConflictDoNothing()

				.returning()

			if (node) appServer.notifyChatCreated(node)
		},

		socket => peerIds.get(socket),

		getDeviceHostname
	)

	registerNotificationHandlers()

	// Отправка системного уведомления о запуске программы (один раз)

	notificationService.sendStartupNotification().catch(() => {})

	// Регистрация действия app:me для фронтенда

	appServer.register('app:me', async () => {
		return {
			deviceId: myDeviceId,

			accountId: accountId,

			name: userName,

			username
		}
	})

	// Действия для проверки и управления активным портом

	let restarting = false

	appServer.register('app:stop-backend', async () => {
		if (process.env.SNAPI_EMBEDDED_ANDROID === '1') {
			throw new Error('Android управляет фоновой службой Snapi.')
		}

		if (restarting) throw new Error('Сервер уже меняет состояние.')

		restarting = true

		setTimeout(() => process.exit(0), 250)

		return { success: true }
	})

	appServer.register('profile:list', async () => profileState())

	appServer.register('profile:switch', switchProfile)

	async function switchProfile(data: { id?: unknown; name?: unknown }) {
		const next = prepareProfileSwitch(data ?? {})

		if (next.activeId !== activeProfileId) await restartBackend(next.commit)

		return { activeId: next.activeId }
	}

	async function restartBackend(commit?: () => void) {
		if (process.env.SNAPI_EMBEDDED_ANDROID === '1') {
			if (!commit)
				throw new Error('Перезапуск встроенного сервера управляется Android.')

			if (restarting) throw new Error('Сервер уже меняет состояние.')

			commit()

			restarting = true

			// The service lives in its own START_STICKY process.

			setTimeout(() => process.kill(process.pid, 'SIGKILL'), 250)

			return
		}

		if (restarting) throw new Error('Сервер уже меняет состояние.')

		restarting = true

		const restartScript = `

      const { spawn } = require("node:child_process");

      const [oldPid, ...args] = process.argv.slice(1);

      const timer = setInterval(() => {

        try {

          process.kill(Number(oldPid), 0);

          return;

        } catch (error) {

          if (error.code !== "ESRCH") process.exit(1);

        }

        clearInterval(timer);

        const child = spawn(process.execPath, args, {

          detached: true, windowsHide: true, stdio: "ignore",

        });

        child.once("error", () => process.exit(1));

        child.unref();

      }, 100);

      setTimeout(() => process.exit(1), 10000).unref();

    `

		try {
			const launcher = spawn(
				process.execPath,

				[
					'-e',

					restartScript,

					'--',

					String(process.pid),

					...process.execArgv,

					...process.argv.slice(1)
				],

				{
					detached: true,

					windowsHide: true,

					stdio: 'ignore',

					env: { ...process.env, SNAPI_PORT: String(appServer.getActivePort()) }
				}
			)

			await new Promise<void>((resolve, reject) => {
				launcher.once('spawn', resolve)

				launcher.once('error', reject)
			})

			commit?.()

			launcher.unref()
		} catch (error) {
			restarting = false

			throw error
		}

		setTimeout(() => process.exit(0), 250)
	}

	appServer.register('app:restart-backend', async () => {
		await restartBackend()

		return { success: true }
	})

	appServer.register('app:port:get', async () => {
		return {
			port: appServer.getActivePort(),

			wsUrl: `ws://127.0.0.1:${appServer.getActivePort()}`,

			httpUrl: `http://127.0.0.1:${appServer.getActivePort()}`
		}
	})

	appServer.addRoute(fileRoutes)

	appServer.addRoute(androidNotificationRoute)

	appServer.addRoute(pluginRoutes)

	// Выбираем порт: из env SNAPI_PORT, аргумента --port или сохраненного port.json (по умолч. 3000)

	registerAiHandlers(aiProvider, {
		async folders() {
			if (!activeProfileId) return []
			return db.select({ id: nodes.id, name: nodes.name, parentId: nodes.parentId })
				.from(nodes).where(eq(nodes.type, 'folder'))
		},
		create: (parentId, type, name) => chatController.createNode(parentId, type, name),
		profiles: profileState,
		switchProfile
	})

	const mcpToken = process.env.SNAPI_MCP_TOKEN
	const development = process.env.SNAPI_AI_DEV === '1' && !!activeProfileId
	appServer.setAiEnabled(!!mcpToken || development)

	if (mcpToken || development) {
		const agentId = 'local-ai'
		appServer.aiGateway.registerAgent({
			id: agentId,
			name: 'Local AI Agent',
			permissions: [
				'plugins.system.ping',
				...(activeProfileId ? ['chats.read', 'notes.read', 'notes.create'] as const : []),
				...(mcpToken ? ['profiles.read', 'profiles.manage'] as const : []),
				...(mcpToken && activeProfileId ? ['folders.read', 'chats.create'] as const : [])
			],
			allChats: !!mcpToken,
			allowedChatIds: ['hello']
		})

		if (mcpToken) {
			appServer.aiTokenManager.createToken({ agentId, name: 'Local MCP' }, mcpToken)
		} else {
			const { token } = appServer.aiTokenManager.createToken({
				agentId, name: 'Local development', expiresInMs: 86400000
			})
			console.log('[AI] Development token (do not share):', token)
		}
	}

	let preferredPort = 3000

	try {
		const appData =
			process.env.APPDATA ||
			(process.env.USERPROFILE
				? path.join(process.env.USERPROFILE, 'AppData', 'Roaming')
				: '')

		if (appData) {
			const cfgPath = path.join(appData, 'Snapi', 'port.json')

			if (fs.existsSync(cfgPath)) {
				const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))

				if (parsed.preferredPort || parsed.port) {
					preferredPort = Number(parsed.preferredPort || parsed.port)
				}
			}
		}
	} catch {}

	const cliPortArg = process.argv.find(a => a.startsWith('--port='))

	if (process.env.SNAPI_PORT) {
		preferredPort = parseInt(process.env.SNAPI_PORT, 10)
	} else if (cliPortArg) {
		const portValue = cliPortArg.split('=')[1]

		if (portValue !== undefined && /^\d+$/.test(portValue)) {
			const port = Number(portValue)

			if (Number.isInteger(port) && port >= 1 && port <= 65535) {
				preferredPort = port
			} else {
				console.warn('[Server] Недопустимый порт:', portValue)
			}
		} else {
			console.warn('[Server] Некорректный аргумент порта:', cliPortArg)
		}
	}

	await appServer.start(preferredPort, {
		allowedOrigins: [
			'http://localhost:5173',

			'http://127.0.0.1:5173',

			'http://localhost:1420',

			'http://127.0.0.1:1420',

			'tauri://localhost',

			'http://tauri.localhost',

			'https://tauri.localhost'
		],

		autoPort: process.env.SNAPI_EMBEDDED_ANDROID !== '1'
	})

	console.log(
		`[App] Все модули успешно запущены на порту ${appServer.getActivePort()}!`
	)
}
