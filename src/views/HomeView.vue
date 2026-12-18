<script setup lang="ts">
import LayoutBackground from '@/components/ChatHome/layout/LayoutBackground.vue'
import LayoutMain from '@/components/ChatHome/layout/LayoutMain.vue'
import DesktopNavigation from '@/components/ChatHome/layout/DesktopNavigation.vue'
import SidebarResizeHandle from '@/components/ChatHome/layout/SidebarResizeHandle.vue'
import LayoutSidebar from '@/components/ChatHome/layout/LayoutSidebar.vue'
import RightSidebar from '@/components/ChatHome/right-sidebar/RightSidebar.vue'
import ContexMenu from '@/components/ui/ContexMenu.vue'
import ModalHost from '@/components/ui/ModalHost.vue'
import { useBackgroundStore } from '@/stores/background'
import { useAppStore } from '@/stores/appLayout'
import { useModalStore } from '@/stores/appModal'
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { useNodeStore } from '@/stores/node'
import {
	ArrowLeft,
	MessagesSquare,
	Settings,
	Smartphone
} from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import { pluginState } from '@/services/plugins/packs'

const modal = useModalStore()
const backgroundStore = useBackgroundStore()
const appStore = useAppStore()

const nodes = useNodeStore()
const route = useRoute()
const router = useRouter()
const conversation = ref(true)
const requestedTab = route.query.settings
const media = window.matchMedia('(max-width: 767px)')
const mobile = ref(media.matches)
const viewport = window.visualViewport
const phoneHeight = ref(viewport?.height ?? window.innerHeight)
function updateHeight() {
	if (!viewport || viewport.scale === 1)
		phoneHeight.value = viewport?.height ?? window.innerHeight
}
viewport?.addEventListener('resize', updateHeight)
onBeforeUnmount(() => viewport?.removeEventListener('resize', updateHeight))
let desktopLeft = appStore.isLeftSidebarOpen
const settingsTab = ref<'appearance' | 'device'>('appearance')
function openPhoneSettings(tab: 'appearance' | 'device') {
	settingsTab.value = tab
	modal.open('settings', { tab })
}
const drawerOpen = computed(
	() =>
		mobile.value && (appStore.isLeftSidebarOpen || appStore.isRightSidebarOpen)
)
function openPhoneChats() {
	modal.close()
	closeDrawers()
	appStore.setLeftSidebar(true)
}
function closeDrawers() {
	appStore.setLeftSidebar(false)
	appStore.setRightSidebar(false)
}
function resize() {
	if (media.matches && !mobile.value) desktopLeft = appStore.isLeftSidebarOpen
	mobile.value = media.matches
	closeDrawers()
	appStore.setLeftSidebar(mobile.value ? !nodes.activeChatId : desktopLeft)
}
if (mobile.value) {
	closeDrawers()
	appStore.setLeftSidebar(
		!nodes.activeChatId ||
			requestedTab === 'appearance' ||
			requestedTab === 'device'
	)
	if (requestedTab === 'appearance' || requestedTab === 'device') {
		openPhoneSettings(requestedTab)
		void router.replace({ query: { ...route.query, settings: undefined } })
	}
}
media.addEventListener('change', resize)
onBeforeUnmount(() => {
	media.removeEventListener('change', resize)
	if (mobile.value) appStore.setLeftSidebar(desktopLeft)
})
watch([() => nodes.chatSelection, () => pluginState.value.views], () => {
	if (mobile.value) closeDrawers()
})
function handleNavigationKey(event: KeyboardEvent) {
	if (
		event.key !== 'ArrowRight' ||
		event.defaultPrevented ||
		event.altKey ||
		event.ctrlKey ||
		event.metaKey ||
		event.shiftKey ||
		modal.activeId
	)
		return
	if (
		(event.target as Element | null)?.closest?.(
			'input,textarea,select,button,[contenteditable=true]'
		)
	)
		return
	if (appStore.isLeftSidebarOpen) return
	event.preventDefault()
	closeDrawers()
	appStore.setLeftSidebar(true)
}
window.addEventListener('keydown', handleNavigationKey)
onBeforeUnmount(() =>
	window.removeEventListener('keydown', handleNavigationKey)
)

function returnToChats() {
	if (!mobile.value) return false
	if (modal.activeId) {
		modal.close()
		return true
	}
	if (appStore.isLeftSidebarOpen) return false
	closeDrawers()
	appStore.setLeftSidebar(true)
	return true
}
const androidWindow = window as Window & { snapiHandleBack?: () => boolean }
androidWindow.snapiHandleBack = returnToChats
onBeforeUnmount(() => {
	delete androidWindow.snapiHandleBack
})

const showPhoneNav = computed(
	() =>
		mobile.value &&
		(modal.activeId
			? modal.activeId === 'settings'
			: drawerOpen.value || !conversation.value)
)

watch(showPhoneNav, show => {
	if (!mobile.value || route.name !== 'home') return
	if (!show && route.query.screen !== 'chat') {
		void router.push({ query: { ...route.query, screen: 'chat' } })
	}
})
watch(
	() => route.query.screen,
	(screen, previous) => {
		if (
			mobile.value &&
			route.name === 'home' &&
			screen !== 'chat' &&
			previous === 'chat'
		) {
			closeDrawers()
			appStore.setLeftSidebar(true)
		}
	}
)
</script>

<template>
	<div
		:style="mobile ? { height: phoneHeight + 'px' } : undefined"
		:class="{ 'with-phone-nav': showPhoneNav }"
		class="home relative flex h-screen w-full overflow-hidden text-white"
		@keydown.esc="drawerOpen && closeDrawers()"
	>
		<!-- Фон -->
		<LayoutBackground
			class="absolute inset-0 z-0"
			:background="backgroundStore.currentBackground"
		/>

		<DesktopNavigation v-if="!mobile" />

		<!-- ПЛАВАЮЩАЯ КНОПКА (Стрелка по центру левого края) -->
		<button
			v-if="!mobile && !appStore.isLeftSidebarOpen"
			@click="appStore.toggleLeftSidebar()"
			class="open-chat-sidebar absolute left-0 top-1/2 -translate-y-1/2 z-50 flex items-center justify-center w-8 h-24 bg-[var(--sidebar-bg,#122131)]/70 backdrop-blur-lg border border-white/10 border-l-0 rounded-r-2xl text-[var(--color-on-surface-variant)] hover:text-white hover:bg-[var(--sidebar-bg,#122131)]/90 hover:w-10 transition-all duration-300 shadow-lg cursor-pointer"
			title="Открыть панель"
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				width="20"
				height="20"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.5"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<polyline points="9 18 15 12 9 6"></polyline>
			</svg>
		</button>

		<LayoutSidebar
			class="home-left relative z-10 flex-shrink-0"
			:inert="mobile && !appStore.isLeftSidebarOpen"
		/>

		<SidebarResizeHandle v-if="!mobile && appStore.isLeftSidebarOpen" side="left" />

		<!-- ГЛАВНАЯ ЗОНА (ЧАТ) -->
		<LayoutMain
			@conversation="conversation = $event"
			@mode-selected="mobile && closeDrawers()"
			:inert="drawerOpen"
			class="chat-workspace relative z-10 min-w-0 flex-1 bg-transparent"
		/>

		<SidebarResizeHandle v-if="!mobile && appStore.isRightSidebarOpen" side="right" />

		<RightSidebar
			:inert="mobile && !appStore.isRightSidebarOpen"
			class="home-right relative z-10 flex-shrink-0"
		/>

		<nav
			v-show="showPhoneNav"
			class="phone-nav"
			:data-tab="modal.activeId === 'settings' ? settingsTab : 'chats'"
			aria-label="Навигация Snapi"
		>
			<button
				type="button"
				:aria-pressed="modal.activeId !== 'settings'"
				@click="openPhoneChats"
			>
				<MessagesSquare :size="20" />
				Чаты
			</button>
			<button
				type="button"
				:aria-pressed="
					modal.activeId === 'settings' && settingsTab === 'appearance'
				"
				@click="openPhoneSettings('appearance')"
			>
				<Settings :size="22" />
				Настройки
			</button>
			<button
				type="button"
				:aria-pressed="
					modal.activeId === 'settings' && settingsTab === 'device'
				"
				@click="openPhoneSettings('device')"
			>
				<Smartphone :size="22" />
				Устройства
			</button>
			<div id="phone-view-menu"></div>
		</nav>
		<ContexMenu />

		<ModalHost />
	</div>
</template>
<style scoped>
.home.sidebar-resizing { cursor: col-resize; user-select: none; }
.home.sidebar-resizing > :is(.home-left, .home-right) { transition: none; }
.home:has(> .desktop-navigation) > .open-chat-sidebar {
	inset-inline-start: 54px;
}

@media (max-width: 767px) {
	.home {
		height: var(--snapi-viewport-height, 100dvh);
		padding-top: env(safe-area-inset-top);
	}
	.home {
		--phone-nav-height: calc(72px + env(safe-area-inset-bottom));
	}
	.phone-nav {
		position: absolute;
		inset: auto 12px calc(8px + env(safe-area-inset-bottom));
		z-index: 56;
		display: flex;
		align-items: stretch;
		height: 58px;
		padding: 3px;
		border-radius: 24px;
		background: var(--color-surface-container);
		border: 1px solid var(--menu-border);
		box-shadow: var(--menu-shadow);
		color: var(--color-on-surface);
	}
	.phone-nav button,
	.phone-nav > div:not(:empty) {
		flex: 1;
		min-width: 0;
	}
	.phone-nav > button,
	.phone-nav :deep(.mode-menu > .trigger) {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 3px;
		font-size: clamp(9px, 2.8vw, 12px);
		line-height: 14px;
		font-weight: 500;
		padding: 0;
		border-radius: 20px;
		min-height: 44px;
		position: relative;
		z-index: 1;
	}
	.phone-nav > button > svg,
	.phone-nav :deep(.mode-menu > .trigger > svg) {
		width: 22px;
		height: 22px;
		flex: 0 0 22px;
		display: block;
	}
	.phone-nav > button[aria-pressed='true'] {
		color: var(--color-accent);
	}
	.phone-nav {
		--count: 3;
		--selected: 0;
		--cell: calc((100% - 6px) / var(--count));
	}
	.phone-nav:has(#phone-view-menu .mode-menu) {
		--count: 4;
	}
	.phone-nav[data-tab='appearance'] {
		--selected: 1;
	}
	.phone-nav[data-tab='device'] {
		--selected: 2;
	}
	.phone-nav:has(#phone-view-menu [aria-expanded='true']) {
		--selected: 3;
	}
	.phone-nav::before {
		content: '';
		position: absolute;
		left: 3px;
		top: 5px;
		bottom: 5px;
		width: var(--cell);
		transform: translateX(calc(var(--selected) * 100%));
		border-radius: 17px;
		background: var(--menu-hover);
		pointer-events: none;
		transition: transform 0.36s cubic-bezier(0.22, 0.8, 0.24, 1);
	}
	@media (prefers-reduced-motion: reduce) {
		.phone-nav::before {
			transition: none;
		}
	}
	.phone-nav :deep(.mode-menu) {
		position: relative;
		inset: auto;
		height: 100%;
		display: block;
	}
	.phone-nav #phone-view-menu:empty {
		display: none;
	}
	.phone-nav :deep(.mode-menu > .trigger) {
		backdrop-filter: none;
	}

	.mobile-back {
		position: absolute;
		z-index: 30;
		top: calc(16px + env(safe-area-inset-top));
		left: 8px;
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		border-radius: 14px;
		border: 1px solid var(--menu-border);
		background: var(--menu-bg);
		color: var(--color-on-surface);
	}
	.drawer-shade {
		position: absolute;
		inset: 0;
		background: rgb(0 0 0/0.45);
		z-index: 31;
	}
	.home-left,
	.home-right {
		position: absolute;
		inset-block: 0;
		height: auto;
		z-index: 32;
		padding-block: env(safe-area-inset-top) env(safe-area-inset-bottom);
		background-color: var(--color-surface-container);
		transition:
			transform 0.22s ease,
			visibility 0.22s;
	}
	.home-left,
	.home-left.is-hidden {
		left: 0;
		border-right: 0;
		width: 100% !important;
	}
	.home-right,
	.home-right.is-hidden {
		right: 0;
		width: min(90vw, 340px) !important;
	}
	@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
		.home-left,
		.home-right,
		.phone-nav {
			background:
				linear-gradient(155deg, rgb(255 255 255 / 12%), transparent 55%),
				color-mix(in srgb, var(--color-surface-container) 64%, transparent);
			-webkit-backdrop-filter: blur(14px) saturate(135%);
			backdrop-filter: blur(14px) saturate(135%);
		}
	}
	.with-phone-nav .home-left,
	.with-phone-nav .home-right,
	.with-phone-nav > .min-w-0 {
		padding-bottom: var(--phone-nav-height);
	}
	.home-left.is-hidden {
		transform: translateX(-100%);
		visibility: hidden;
	}
	.home-right.is-hidden {
		transform: translateX(100%);
		visibility: hidden;
	}
	.home-left > :deep(div),
	.home-right > :deep(div) {
		width: 100%;
	}
}
@media (prefers-reduced-motion: reduce) {
	.home-left,
	.home-right {
		transition: none;
	}
}
</style>
