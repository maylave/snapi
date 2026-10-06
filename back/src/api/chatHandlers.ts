import { appServer } from './AppServer.js'
import { ChatController } from '../controllers/ChatController.js'

export function registerChatHandlers(chatController: ChatController) {
	appServer.register('chat:load', async () => {
		return await chatController.loadInitialData()
	})

	appServer.register('chat:create', async data => {
		return await chatController.createNode(
			data.parentId,
			data.type,
			data.name,
			data.metadata
		)
	})

	appServer.register('chat:delete', async data => {
		await chatController.deleteNode(data.id)
		return { success: true }
	})
}
