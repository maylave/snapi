import { FileManager } from './FileManager.js'
import { MessageDbService } from '../repositories/MessageRepository.js'
import { MessageController } from '../controllers/MessageController.js'

const messageRepo = new MessageDbService()

export function handleTextPacket(
	ws: any,
	message: any,
	messageController: MessageController
) {
	if (!message.type) return

	// ПЕРЕХВАТЫВАЕМ ПОДГОТОВКУ К ФАЙЛУ
	if (message.type === 'FILE_INCOMING') {
		FileManager.expectFile(ws, message.meta)
		return
	}

	// Остальные текстовые пакеты
	if (message.type === 'MESSAGE_SYNC') {
		messageController.handleIncomingPacket(message)
	}
}

export async function handleBinaryPacket(ws: any, buffer: Buffer) {
	// ПРИНИМАЕМ БИНАРНИК
	const savedMeta = FileManager.receiveBinary(ws, buffer)

	// Берем ID отправителя из WS-сессии
	const sender = ws.deviceId || 'unknown-device'

	// ЕСЛИ ФАЙЛ УСПЕШНО СОХРАНЕН -> ЗАПИСЫВАЕМ В БАЗУ ДАННЫХ
	if (savedMeta) {
		try {
			await messageRepo.createMessage({
				chatId: 'test-chat-1',
				senderId: sender,
				type: 'file',
				text: `Файл: ${savedMeta.fileName}`,
				metadata: {
					filePath: savedMeta.filePath,
					fileName: savedMeta.fileName,
					size: buffer.length
				},
				createdAt: Date.now()
			})
			console.log(
				`[DB] Информация о файле ${savedMeta.fileName} от ${sender} записана в БД!`
			)
		} catch (err) {
			console.error(`[DB] Ошибка БД:`, err)
		}
	}
}
