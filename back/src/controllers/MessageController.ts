import fs from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import { MessageDbService } from '../repositories/MessageRepository.js'
import { UserController } from './UserController.js'
import { appServer } from '../api/AppServer.js'

// 1. Импортируем новый FileManager вместо старых функций
import { FileManager } from '../network/FileManager.js'
import { sendTextToDevice, activePeers } from '../network/NetworkManager.js'

export type MessageAction =
	| 'NEW_MESSAGE'
	| 'EDIT_MESSAGE'
	| 'DELETE_MESSAGE'
	| 'READ_STATUS'

export interface MessageNetworkPacket {
	type: 'MESSAGE_SYNC'
	senderDeviceId: string
	payload: {
		action: MessageAction
		data: any
		timestamp: number
	}
}

export class MessageController {
	constructor(
		private myDeviceId: string,
		private userController: UserController,
		private messageRepo: MessageDbService
	) {}

	// ==========================================
	// 1. ЛОКАЛЬНЫЕ ДЕЙСТВИЯ (ЧАТЫ И ТЕКСТ)
	// ==========================================

	async sendMessage(chatId: string, text: string, metadata: any = null) {
		const message = await this.messageRepo.createMessage({
			chatId,
			senderId: this.myDeviceId,
			type: 'text',
			text,
			metadata,
			createdAt: Date.now()
		})

		await this.broadcastMessageEvent('NEW_MESSAGE', { message })
		appServer.notifyNewMessage(chatId, message)

		return message
	}

	async editMessage(messageId: string, newText: string) {
		const updatedMessage = await this.messageRepo.updateMessage(
			messageId,
			newText
		)

		await this.broadcastMessageEvent('EDIT_MESSAGE', {
			message: updatedMessage
		})
		appServer.notify('message:edited', { messageId, newText })

		return updatedMessage
	}

	async deleteMessage(messageId: string, chatId: string) {
		await this.messageRepo.deleteMessage(messageId)

		await this.broadcastMessageEvent('DELETE_MESSAGE', { messageId, chatId })
		appServer.notify('message:deleted', { messageId, chatId })
	}

	async loadMessagesChunk(
		chatId: string,
		limit: number = 20,
		offset: number = 0
	) {
		return await this.messageRepo.getMessagesByChatId(chatId, limit, offset)
	}

	// ==========================================
	// 2. ОПТИМИЗИРОВАННАЯ РАБОТА С ФАЙЛАМИ
	// ==========================================

	async sendFileMessage(
		chatId: string,
		filePath: string,
		fileName: string,
		fileSize: number
	) {
		appServer.notifyFileTransfer(fileName, fileName, 0, 'upload', 'started')

		try {
			// 2. Используем новый FileManager для трансляции файла
			FileManager.broadcastFile(filePath, fileName, fileName, activePeers)

			// Сохраняем информацию о файле в базу данных
			const message = await this.messageRepo.createMessage({
				chatId,
				senderId: this.myDeviceId,
				type: 'file',
				text: fileName,
				metadata: { fileName, fileSize, path: filePath },
				createdAt: Date.now()
			})

			appServer.notifyFileTransfer(
				fileName,
				fileName,
				100,
				'upload',
				'completed'
			)
			appServer.notifyNewMessage(chatId, message)
			await this.broadcastMessageEvent('NEW_MESSAGE', { message })

			return message
		} catch (error: any) {
			appServer.notifyFileTransfer(fileName, fileName, 0, 'upload', 'error')
			appServer.notifyError('Ошибка передачи файла', error.message)
			throw error
		}
	}

	// ==========================================
	// 3. СЕТЕВЫЕ ДЕЙСТВИЯ (Входящие P2P пакеты)
	// ==========================================

	async handleIncomingPacket(packet: MessageNetworkPacket) {
		// Игнорируем чужие типы пакетов и собственное "эхо"
		if (
			packet.type !== 'MESSAGE_SYNC' ||
			packet.senderDeviceId === this.myDeviceId
		) {
			return
		}

		const isTrusted = await this.userController.isDeviceTrusted(
			packet.senderDeviceId
		)
		if (!isTrusted) {
			console.warn(
				`[MessageController] Блокировка сообщений от недоверенного устройства: ${packet.senderDeviceId}`
			)
			return
		}

		try {
			const { action, data } = packet.payload

			switch (action) {
				case 'NEW_MESSAGE':
					await this.messageRepo.saveRawMessage(data.message)
					appServer.notifyNewMessage(data.message.chatId, data.message)
					break

				case 'EDIT_MESSAGE':
					await this.messageRepo.updateMessage(
						data.message.id,
						data.message.text
					)
					appServer.notify('message:edited', {
						messageId: data.message.id,
						newText: data.message.text
					})
					break

				case 'DELETE_MESSAGE':
					await this.messageRepo.deleteMessage(data.messageId)
					appServer.notify('message:deleted', {
						messageId: data.messageId,
						chatId: data.chatId
					})
					break

				case 'READ_STATUS':
					await this.messageRepo.markAsRead(data.messageIds)
					appServer.notify('message:read', { messageIds: data.messageIds })
					break
			}
		} catch (error: any) {
			console.error(
				'[MessageController] Ошибка обработки сетевого сообщения:',
				error
			)
			appServer.notifyError('Ошибка синхронизации сообщений', error.message)
		}
	}

	// ==========================================
	// 4. ВНУТРЕННИЕ МЕТОДЫ
	// ==========================================

	private async broadcastMessageEvent(action: MessageAction, data: any) {
		const packet: MessageNetworkPacket = {
			type: 'MESSAGE_SYNC',
			senderDeviceId: this.myDeviceId,
			payload: {
				action,
				data,
				timestamp: Date.now()
			}
		}

		// Отправляем пакет только на проверенные (trusted) устройства
		const trustedDevices = await this.userController.getAllTrustedDevices()

		for (const device of trustedDevices) {
			sendTextToDevice(device.deviceId, packet)
		}
	}
}
