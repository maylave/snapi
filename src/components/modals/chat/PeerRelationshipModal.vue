<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Laptop, UserRound, X } from 'lucide-vue-next'
import { api } from '@/api/client'
import { useModalStore } from '@/stores/appModal'
import { useNodeStore } from '@/stores/node'

type Target = {
	deviceId: string
	name: string
	contact?: boolean
	reply?: boolean
	ip?: string
	port?: number
}
const modal = useModalStore()
const nodes = useNodeStore()
const target = computed(() => modal.payload as Target | null)
const kind = ref<'personal' | 'contact'>('contact')
const syncAll = ref(false)
const busy = ref(false)
const error = ref('')
watch(
	target,
	peer => {
		syncAll.value = false
		kind.value = peer?.contact === false ? 'personal' : 'contact'
	},
	{ immediate: true }
)

async function save() {
	const peer = target.value
	if (!peer || busy.value) return
	const relationship = kind.value
	const grantAll = relationship === 'personal' && syncAll.value
	busy.value = true
	error.value = ''
	try {
		let device = (await api.request('device:list')).find(
			item => item.deviceId === peer.deviceId
		)
		if (!device?.connected && peer.ip && peer.port) {
			device = (
				await api.request('device:connect', { ip: peer.ip, port: peer.port })
			).device
			if (device?.deviceId !== peer.deviceId)
				throw new Error('Устройство пока недоступно.')
		}
		const { chatId } = await api.request('device:relationship:set', {
			deviceId: peer.deviceId,
			kind: relationship,
			reply: peer.reply
		})
		if (grantAll) {
			await api.request('device:access:set', {
				deviceId: peer.deviceId,
				mode: 'all',
				minutes: 0
			})
		}
		if (chatId) {
			await nodes.fetchNodes()
			await nodes.selectChat(chatId)
		}
		modal.close('peer-relationship')
	} catch (reason) {
		error.value =
			reason instanceof Error ? reason.message : 'Не удалось подключиться.'
	} finally {
		busy.value = false
	}
}
</script>

<template>
	<div
		class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-md"
		@click.self="modal.close('peer-relationship')"
	>
		<form
			role="dialog"
			aria-modal="true"
			aria-labelledby="peer-title"
			@submit.prevent="save"
			class="grid max-h-[85dvh] w-full max-w-80 gap-4 overflow-auto rounded-3xl border border-(--menu-border) bg-(--color-surface-container) p-5 text-on-surface"
		>
			<header class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<h2
						id="peer-title"
						class="text-lg font-semibold"
					>
						{{
							target?.reply ? 'Запрос на подключение' : 'Подключить устройство'
						}}
					</h2>
					<p class="break-words text-sm text-on-surface-variant">
						{{ target?.name }}
					</p>
				</div>
				<button
					type="button"
					class="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-(--menu-hover)"
					aria-label="Закрыть"
					@click="modal.close('peer-relationship')"
				>
					<X :size="18" />
				</button>
			</header>
			<fieldset
				:disabled="busy"
				class="grid gap-2"
			>
				<legend class="sr-only">Тип подключения</legend>
				<label
					class="flex cursor-pointer items-center gap-3 rounded-xl border border-(--menu-border) p-3 has-checked:border-accent"
				>
					<UserRound
						:size="20"
						class="shrink-0 text-accent"
					/>
					<span class="flex-1">
						<strong class="block">Контакт</strong>
						<small>Отдельный чат. Остальные чаты закрыты.</small>
					</span>
					<input
						v-model="kind"
						type="radio"
						value="contact"
						class="accent-(--color-accent)"
					/>
				</label>
				<label
					class="flex cursor-pointer items-center gap-3 rounded-xl border border-(--menu-border) p-3 has-checked:border-accent"
				>
					<Laptop
						:size="20"
						class="shrink-0 text-accent"
					/>
					<span class="flex-1">
						<strong class="block">Моё устройство</strong>
						<small>
							Выберите, какие данные передавать.
						</small>
					</span>
					<input
						v-model="kind"
						type="radio"
						value="personal"
						class="accent-(--color-accent)"
					/>
				</label>
				<label v-if="kind === 'personal'" class="flex items-start gap-3 p-2">
					<input v-model="syncAll" type="checkbox" class="mt-1 accent-(--color-accent)" />
					<span>
						<strong class="block">Синхронизировать все чаты</strong>
						<small>Открыть доступ к истории и вложениям до отключения в настройках. Включите на обоих устройствах.</small>
					</span>
				</label>
			</fieldset>
			<p
				v-if="kind === 'contact'"
				class="text-sm text-on-surface-variant"
			>
				Обмен начнётся, когда второй человек подтвердит контакт.
			</p>
			<p
				v-if="error"
				role="alert"
				class="text-sm text-error"
			>
				{{ error }}
			</p>
			<button
				type="submit"
				:disabled="busy"
				class="min-h-11 rounded-xl bg-accent px-4 font-medium text-black disabled:opacity-60"
			>
				{{
					busy
						? 'Подключаем…'
						: kind === 'contact'
							? 'Добавить контакт'
							: syncAll ? 'Подключить и синхронизировать' : 'Только подключить'
				}}
			</button>
		</form>
	</div>
</template>
