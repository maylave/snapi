import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { hasVerifiedProfile } from '@/utils/profileSession'
import { useAppLockStore } from '@/stores/appLock'

export async function openMiniChat() {
	const lock = useAppLockStore()

	if (lock.locked || !hasVerifiedProfile()) {
		return
	}

	const win = await WebviewWindow.getByLabel('mini-chat')

	if (!win) {
		console.error('Окно mini-chat не найдено')
		return
	}

	await win.show()
	await win.setFocus()
}

export async function hideMiniChat() {
	const win = await WebviewWindow.getByLabel('mini-chat')

	await win?.hide()
}

export async function toggleMiniChat() {
	const win = await WebviewWindow.getByLabel('mini-chat')

	if (!win) return

	if (await win.isVisible()) {
		await hideMiniChat()
	} else {
		await openMiniChat()
	}
}
