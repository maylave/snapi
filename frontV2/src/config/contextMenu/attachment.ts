import type { MenuActionItem } from '@/types/menu'

export interface AttachmentMenuHandlers {
	onPickImage: () => void
	onPickFile: () => void
}

export function getAttachmentMenuItems(
	handlers: AttachmentMenuHandlers
): MenuActionItem[] {
	return [
		{
			id: 'image',
			label: 'Фото или видео',
			icon: '🖼',
			action: handlers.onPickImage
		},
		{ id: 'file', label: 'Файл', icon: '📎', action: handlers.onPickFile }
	]
}
