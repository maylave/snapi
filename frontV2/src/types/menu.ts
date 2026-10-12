export interface MenuActionItem {
	id: string
	label?: string
	icon?: string // эмодзи или символ
	shortcut?: string // подсказка справа, например 'Ctrl+C'
	action?: () => void
	danger?: boolean // красный пункт (цвет из --menu-danger)
	colorClass?: string // любой свой tailwind-класс цвета
	disabled?: boolean
	separator?: boolean
}
