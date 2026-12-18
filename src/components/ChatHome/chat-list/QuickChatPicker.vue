<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue"
import { Check, ChevronDown, Clock3, MessageSquare, Pin, Plus, Search } from "lucide-vue-next"
import { useNodeStore } from "@/stores/node"
import { useChatNavigation } from "./useChatNavigation"

const nodes = useNodeStore()
const { ancestors, pinnedChats, recentChats } = useChatNavigation()
const open = ref(false)
const query = ref("")
const index = ref(0)
const input = ref<HTMLInputElement>()
const list = ref<HTMLElement>()
const active = computed(() => nodes.nodes.find(node => node.id === nodes.activeChatId))
const entries = computed(() => {
  const pinned = new Set(pinnedChats.value.map(chat => chat.id))
  const recent = new Set(recentChats.value.map(chat => chat.id))
  const ordered = [...pinnedChats.value, ...recentChats.value, ...nodes.nodes.filter(node => node.type === "chat")]
  return Array.from(new Map(ordered.map(chat => [chat.id, chat])).values(), chat => {
    const path = ancestors(chat.parentId).map(folder => folder.label).join(" / ")
    const icon = pinned.has(chat.id) ? Pin : recent.has(chat.id) ? Clock3 : MessageSquare
    return { id: chat.id, label: chat.label, path, icon, key: (chat.label + " " + path).toLowerCase() }
  })
})
const results = computed(() => {
  const words = query.value.toLowerCase().trim().split(/\s+/)
  return entries.value.filter(chat => words.every(word => chat.key.includes(word)))
})

watch(query, () => {
  index.value = 0
  if (list.value) list.value.scrollTop = 0
})
watch(results, rows => { if (index.value >= rows.length) index.value = 0 })

function toggle() {
  open.value = !open.value
  query.value = ""
  index.value = 0
  if (open.value) nextTick(() => input.value?.focus())
}

function move(step: number) {
  const count = results.value.length
  if (!count) return
  index.value = (index.value + step + count) % count
  list.value?.children[index.value]?.scrollIntoView({ block: "nearest" })
}

function choose(id?: string) {
  if (id === undefined) return
  open.value = false
  if (id !== nodes.activeChatId) void nodes.selectChat(id)
  nextTick(() => document.querySelector<HTMLTextAreaElement>("[data-chat-composer]")?.focus())
}
</script>

<template>
  <div class="min-w-0 max-w-[72%] cursor-default" @keydown.esc.stop.prevent="open = false"
    @focusout="!($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node | null) && (open = false)">
    <button class="flex w-full items-center gap-1.5 rounded-md px-1 py-1 font-semibold hover:bg-(--menu-hover)"
      :aria-expanded="open" aria-label="Выбрать чат" @mousedown.prevent @click="toggle">
      <MessageSquare :size="13" class="shrink-0 text-accent" />
      <span class="truncate">{{ active?.label || "Новый чат" }}</span>
      <ChevronDown :size="13" class="shrink-0 transition-transform" :class="{ 'rotate-180': open }" />
    </button>
    <div v-if="open" class="absolute inset-x-1.5 top-9 z-50 flex max-h-[calc(100%-48px)] flex-col rounded-xl border border-(--menu-border) bg-(--color-surface-container-high) p-1.5 shadow-xl"
      @mousedown.prevent>
      <label class="flex shrink-0 items-center gap-2 rounded-lg bg-(--color-surface-container) px-2 py-2 focus-within:ring-1 focus-within:ring-accent">
        <Search :size="14" class="shrink-0 text-on-surface-variant" />
        <input ref="input" v-model="query" placeholder="Чат или папка" aria-label="Поиск чатов" autocomplete="off"
          class="min-w-0 flex-1 bg-transparent outline-none" @mousedown.stop
          @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)"
          @keydown.enter.prevent="choose(results[index]?.id)" />
      </label>
      <div ref="list" class="my-1 min-h-0 overflow-y-auto custom-scrollbar">
        <button v-for="(chat, i) in results" :key="chat.id" :title="[chat.path, chat.label].filter(Boolean).join(' / ')"
          class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-(--menu-hover)"
          :class="{ 'bg-accent/15': index === i }" @mousemove="index = i" @click="choose(chat.id)">
          <component :is="chat.icon" :size="13" class="shrink-0 text-on-surface-variant" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-medium">{{ chat.label }}</span>
            <span v-if="chat.path" class="block truncate text-[10px] text-on-surface-variant">{{ chat.path }}</span>
          </span>
          <Check v-if="chat.id === nodes.activeChatId" :size="14" class="shrink-0 text-accent" />
        </button>
        <p v-if="!results.length" class="py-4 text-center text-on-surface-variant">Чатов не найдено</p>
      </div>
      <button class="flex shrink-0 items-center gap-2 border-t border-(--menu-border) px-2 pt-2 pb-1 font-medium text-accent" @click="choose('')">
        <Plus :size="14" /> Новый чат
      </button>
    </div>
  </div>
</template>
