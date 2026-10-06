import { db } from './db/db.js'
import { usersTable, nodes } from './db/sqema.js'
import { generateIdUser } from './utils/accountId.js'

import {
	startWebSocketServer,
	onTextMessage,
	onBinaryMessage
} from './network/NetworkManager.js'
import { appServer } from './api/AppServer.js'
import { UserController } from './controllers/UserController.js'
import { MessageController } from './controllers/MessageController.js'
import { UserDbService } from './repositories/DeviceDiscoverer.js'
import { MessageDbService } from './repositories/MessageRepository.js'
import { handleTextPacket, handleBinaryPacket } from './network/handlers.js'

export async function startApp() {
	const userName = 'Артем'
	const accountId = generateIdUser(userName)
	const myDeviceId = `device-${accountId}-01`

	// Инициализация БД
	try {
		await db.insert(usersTable).values({ name: userName, accountId })
	} catch (e) {}
	try {
		await db
			.insert(nodes)
			.values({ id: 'test-chat-1', type: 'chat', name: 'Тестовая комната' })
	} catch (e) {}

	// Контроллеры
	const userController = new UserController(new UserDbService(), accountId)
	const messageController = new MessageController(
		myDeviceId,
		userController,
		new MessageDbService()
	)

	// Авторизуем тестовый браузер заранее
	await userController.handleDiscoveredDevice(
		'test-pc-01',
		accountId,
		'127.0.0.1',
		'pc'
	)

	// Сеть (P2P порт 8080)
	startWebSocketServer(8080)
	onTextMessage((ws, msg) => handleTextPacket(ws, msg, messageController))
	onBinaryMessage((ws, buf) => handleBinaryPacket(ws, buf))

	// API для интерфейса Vue (порт 3000)
	appServer.register('message:send', async (data: any) => {
		return await messageController.sendMessage(data.chatId, data.text)
	})
	appServer.start(3000)

	console.log(`[App] Все модули успешно запущены!`)
}
