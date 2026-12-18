import type { SettingDefinition, SettingRange } from '@/types/settings'
import UiToggle from '@/components/ui/UiToggle.vue'
import UiSelect from '@/components/ui/UiSelect.vue'

import UiNumberInput from '@/components/ui/UiNumberInput.vue'

import { G, PERCENT, TAB, stepped, PERCENT_CSS } from '../shared'

export const chatNavigationMode: SettingDefinition = {
	id: 'chat_navigation_mode',
	label: 'Папки и чаты',
	description: 'В гибридном режиме папка открывается отдельно, если в ней от 10 чатов или от 2 вложенных папок.',
	type: 'select',
	component: UiSelect,
	defaultValue: 'tree',
	category: TAB,
	group: G.sidebar,
	options: [
		{ value: 'tree', label: 'Дерево' },
		{ value: 'explorer', label: 'Проводник' },
		{ value: 'hybrid', label: 'Гибрид' },
	],
}

export const desktopNavigation: SettingDefinition = {
	id: 'desktop_navigation',
	label: 'Быстрая навигация на ПК',
	description: 'Показывает слева кнопки главной, галереи, плагинов и настроек.',
	type: 'toggle',
	component: UiToggle,
	defaultValue: true,
	category: TAB,
	group: G.sidebar,
}

export const sidebarWidth: SettingDefinition = {
		id: 'sidebar_width',
		label: 'Ширина левой панели',
		description: 'Точное значение в пикселях',
		type: 'input',
		component: UiNumberInput,
		defaultValue: 280,
		category: TAB,
		group: G.sidebar,
		range: { min: 200, max: 400, step: 10 },
		css: { var: '--sidebar-width', unit: 'px' }
	}

export const rightSidebarWidth: SettingDefinition = {
		id: 'right_sidebar_width',
		label: 'Ширина правой панели',
		description: 'Точное значение в пикселях',
		type: 'input',
		component: UiNumberInput,
		defaultValue: 320,
		category: TAB,
		group: G.sidebar,
		range: { min: 240, max: 460, step: 10 },
		css: { var: '--right-sidebar-width', unit: 'px' }
	}

export const sidebarSettings: SettingDefinition[] = [
	chatNavigationMode,
	desktopNavigation,
	sidebarWidth,
	rightSidebarWidth,

	stepped(
		'sidebar_bg_opacity',
		G.sidebar,
		'Плотность фона сайдбара',
		'--sidebar-bg-opacity',
		40,
		PERCENT,
		PERCENT_CSS
	),
	stepped(
		'sidebar_item_radius',
		G.sidebar,
		'Скругление пунктов',
		'--sidebar-item-radius',
		8,
		{ min: 0, max: 16, step: 2, unit: 'px', majorEvery: 4 },
		{ unit: 'px' }
	)
]
