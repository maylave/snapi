import { createRouter, createWebHashHistory } from 'vue-router'

import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'

import HomeView from '../views/HomeView.vue'
import startView from '@/views/startView.vue'
import Notification from '@/views/Notification.vue'
import PluginView from '@/views/PluginView.vue'
import ChatMiniView from '@/views/ChatMiniView.vue'

import { hasVerifiedProfile } from '@/utils/profileSession'

const router = createRouter({
	history: createWebHashHistory(),

	routes: [
		{
			path: '/',
			name: 'start',
			component: startView
		},
		{
			path: '/home',
			name: 'home',
			component: HomeView,
			meta: { requiresAuth: true }
		},
		{
			path: '/plugin',
			name: 'plugin',
			component: PluginView
		},
		{
			path: '/gallery',
			name: 'gallery',
			component: () => import('@/views/GalleryView.vue'),
			meta: { requiresAuth: true }
		},
		{
			path: '/notification',
			name: 'notification',
			component: Notification
		},
		{
			path: '/mini-chat',
			name: 'mini-chat',
			component: ChatMiniView,
			meta: { requiresAuth: true }
		}
	]
})

router.beforeEach(to => {
	const windowLabel = isTauri() ? getCurrentWindow().label : 'main'

	if (windowLabel === 'mini-chat') {
		if (to.name !== 'mini-chat') {
			return { name: 'mini-chat' }
		}

		return hasVerifiedProfile()
	}

	if (to.name === 'mini-chat') return { name: 'start' }
	if (to.meta.requiresAuth && !hasVerifiedProfile()) {
		return { name: 'start' }
	}

	return true
})

export default router
