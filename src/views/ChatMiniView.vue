<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { MessageSquare, Minus } from "lucide-vue-next"
import { getCurrentWindow } from "@tauri-apps/api/window"
import ChatView from "@/components/ChatHome/layout/ChatView.vue"
import ModalHost from "@/components/ui/ModalHost.vue"
import ContexMenu from "@/components/ui/ContexMenu.vue"
import { useNodeStore } from "@/stores/node"
import { useModalStore } from "@/stores/appModal"
import { api } from "@/api/client"
import { hasVerifiedProfile, profileKey, profileStorageKey, readProfiles, verifyProfile } from "@/utils/profileSession"

const mini = getCurrentWindow()
const nodes = useNodeStore()
const modal = useModalStore()
const ready = ref(false)
const error = ref("")
const chats = computed(() => nodes.nodes.filter(node => node.type === "chat"))
let revision = 0

async function refresh() {
  const request = ++revision
  error.value = ""
  try {
    const { activeId } = await readProfiles()
    if (request !== revision) return
    if (!activeId || activeId !== localStorage.getItem(profileKey)) {
      ready.value = false
      error.value = "Выберите профиль в основном окне Snapi."
      return
    }
    verifyProfile()
    if (!hasVerifiedProfile()) return
    if (!ready.value) {
      await nodes.fetchNodes()
      if (request !== revision) return
      const last = localStorage.getItem(profileStorageKey("snapi.lastChat"))
      if (last && chats.value.some(chat => chat.id === last)) await nodes.selectChat(last)
      if (request !== revision) return
      ready.value = true
    }
    await nextTick()
    if (!modal.activeId) document.querySelector<HTMLElement>('[contenteditable="true"], textarea')?.focus()
  } catch {
    if (request === revision) error.value = "Нет связи с сервером Snapi"
  }
}

function onStorage(event: StorageEvent) {
  if (event.key !== profileKey) return
  revision++
  ready.value = false
  void mini.hide().then(() => location.reload())
}

function escape(event: KeyboardEvent) {
  if (event.key === "Escape" && !event.defaultPrevented && !modal.activeId) void mini.hide()
}

watch(api.status, status => {
  if (status !== "open") {
    revision++
    ready.value = false
    error.value = "Подключение к Snapi…"
  } else if (document.hasFocus()) void refresh()
})

onMounted(() => {
  window.addEventListener("focus", refresh)
  window.addEventListener("storage", onStorage)
  window.addEventListener("keydown", escape)
  if (document.hasFocus()) void refresh()
})
onBeforeUnmount(() => {
  window.removeEventListener("focus", refresh)
  window.removeEventListener("storage", onStorage)
  window.removeEventListener("keydown", escape)
})
</script>

<template>
  <main class="flex h-dvh flex-col overflow-hidden rounded-[10px] border border-(--menu-border) bg-(--color-surface-container) text-on-surface">
    <header data-tauri-drag-region class="flex h-8 shrink-0 cursor-move items-center gap-1 border-b border-(--menu-border) px-2 text-xs">
      <select v-if="ready" aria-label="Выбрать чат" class="min-w-0 max-w-[65%] cursor-pointer truncate bg-transparent font-semibold"
        :value="nodes.activeChatId" @change="nodes.selectChat(($event.target as HTMLSelectElement).value)">
        <option value="">✦ Новый чат</option>
        <option v-for="chat in chats" :key="chat.id" :value="chat.id">{{ chat.label }}</option>
      </select>
      <button class="ml-auto grid size-6 cursor-pointer place-items-center rounded-full text-on-surface-variant hover:bg-(--menu-hover)" title="Скрыть (Esc)" aria-label="Скрыть" @click="mini.hide()">
        <Minus :size="14" />
      </button>
    </header>
    <div v-if="error" role="alert" class="m-auto text-center text-sm">
      {{ error }}
      <button class="block mx-auto mt-3 underline" @click="refresh">Повторить</button>
    </div>
    <div v-else-if="ready" class="relative min-h-0 flex-1">
      <ChatView compact>
        <template #empty>
          <div class="text-center text-xs text-on-surface-variant">
            <MessageSquare class="mx-auto mb-2" :size="24" />
            Быстрая заметка
          </div>
        </template>
      </ChatView>
      <ContexMenu />
      <ModalHost />
    </div>
    <p v-else class="m-auto text-sm">Загрузка чатов…</p>
  </main>
</template>

<style scoped>
option {
  background: var(--color-surface-container);
  color: var(--color-on-surface);
}
</style>
