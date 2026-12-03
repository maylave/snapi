// src/config/hotkeys.ts

export type HotkeyAction =
	| 'toggle_settings'
	| 'open_device_qr'
	| 'scan_device_qr'
	| 'toggle_editor'
	| 'close_modal'
	| 'new_message'
	| 'search'
	| 'toggle_search'

export interface HotkeyBinding {
	action: HotkeyAction
	key: string
	ctrl?: boolean
	shift?: boolean
	alt?: boolean
	meta?: boolean
	label: string
}

export const DEVICE_QR_HOTKEYS = [
	{ action: 'open_device_qr', key: 'q', alt: true, label: 'Показать свой QR-код' },
	{ action: 'scan_device_qr', key: 'q', alt: true, shift: true, label: 'Открыть сканер QR-кодов' }
] as const satisfies readonly HotkeyBinding[]

export const DEFAULT_HOTKEYS: HotkeyBinding[] = [
	...DEVICE_QR_HOTKEYS,
	{
		action: 'toggle_settings',
		key: ',',
		ctrl: true,
		label: 'Открыть настройки'
	},
	{
		action: 'toggle_editor',
		key: 'e',
		alt: true,
		label: 'Открыть / скрыть редактор заметок'
	},
	{
		action: 'close_modal',
		key: 'Escape',
		label: 'Закрыть модальное окно'
	},
	{
		action: 'toggle_search',
		key: 'f',
		shift: true,
		label: 'Закрыть модальное окно'
	}
]
