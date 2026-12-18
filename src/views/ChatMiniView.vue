<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { Plus, Send, Minus, MessageSquare, ChevronDown, Hash, FileText, Image, Music, Folder, X, Download } from 'lucide-vue-next'

type Attachment = { file: File; url: string }
type Message = { id: number; text: string; own: boolean; destination?: string; tags?: string[]; attachment?: Attachment }
const emit = defineEmits<{ send: [payload: { text: string; destination: string; tags: string[]; files: File[] }] }>()
const chats = ['Входящие', 'Работа', 'Учёба', 'Snapi', 'Программирование', 'Личное', 'Медиа']
const knownTags = ['идея', 'важно', 'работа', 'учёба', 'python', 'код', 'срочно', 'snapi']
const target = ref('auto')
const text = ref('')
const tags = ref<string[]>([])
const tagText = ref('')
const pending = ref<File[]>([])
const messages = ref<Message[]>([])
const opened = ref(true)
const menu = ref(false)
const editingTags = ref(false)
const dragging = ref(false)
const showDown = ref(false)
const suggestionsOpen = ref(true)
const list = ref<HTMLElement>()
const input = ref<HTMLInputElement>()
const picker = ref<HTMLInputElement>()
const folderPicker = ref<HTMLInputElement>()
const root = ref<HTMLElement>()
const urls: string[] = []
let id = 0
const rules: [string, RegExp][] = [
  ['Snapi', /snapi|снапи|плагин/i], ['Работа', /работ|студент|зач[её]т|урок/i],
  ['Учёба', /уч[её]б|колледж|лекци|экзамен/i], ['Программирование', /python|javascript|html|css|rust|код|программ|\.py\b|\.js\b/i],
  ['Личное', /личн|покуп|домой/i]
]
const destination = computed(() => {
  if (target.value !== 'auto') return target.value
  const content = [text.value, ...tags.value, ...pending.value.map(f => f.name)].join(' ')
  return rules.find(([, pattern]) => pattern.test(content))?.[0] ?? (pending.value.some(f => /^(image|video|audio)\//.test(f.type)) ? 'Медиа' : 'Входящие')
})
const token = computed(() => text.value.match(/(?:^|\s)([#@])([^\s#@]*)$/u))
const suggestions = computed(() => {
  const m = token.value
  if (!m || !suggestionsOpen.value || menu.value) return []
  const values = m[1] === '#' ? [...new Set([...knownTags, m[2] || ''])].filter(Boolean) : chats
  return values.filter(v => v.toLowerCase().startsWith((m[2] || '').toLowerCase())).slice(0, 6)
})
function addTag(value: string) {
  const tag = value.trim().replace(/^#+/, '').slice(0, 30)
  if (tag && tags.value.length < 8 && !tags.value.includes(tag)) tags.value.push(tag)
}
function commitTag() { addTag(tagText.value); tagText.value = ''; editingTags.value = false; input.value?.focus() }
function choose(value: string) {
  const m = token.value
  if (!m) return
  if (m[1] === '#') addTag(value); else target.value = value
  text.value = text.value.slice(0, m.index) + (m[0].startsWith(' ') ? ' ' : '')
  suggestionsOpen.value = false
  input.value?.focus()
}
function size(n: number) { return n < 1024 ? `${n} Б` : n < 1048576 ? `${(n / 1024).toFixed(1)} КБ` : `${(n / 1048576).toFixed(1)} МБ` }
function pick(kind: 'files' | 'media' | 'audio' | 'folder') {
  menu.value = false
  if (kind === 'folder') { folderPicker.value?.click(); return }
  if (picker.value) { picker.value.accept = { files: '', media: 'image/*,video/*', audio: 'audio/*' }[kind]; picker.value.click() }
}
function onFiles(e: Event) { const el = e.target as HTMLInputElement; pending.value.push(...Array.from(el.files ?? [])); el.value = '' }
function drop(e: DragEvent) { dragging.value = false; pending.value.push(...Array.from(e.dataTransfer?.files ?? [])) }
function updateScroll() { const el = list.value; showDown.value = !!el && el.scrollHeight - el.scrollTop - el.clientHeight > 40 }
async function scrollBottom(smooth = true) { await nextTick(); list.value?.scrollTo({ top: list.value.scrollHeight, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }); updateScroll() }
function send() {
  const clean = text.value.replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (_, space: string, tag: string) => { addTag(tag); return space }).trim()
  if (!clean && !pending.value.length) return
  const meta = { destination: destination.value, tags: [...tags.value], own: true }
  emit('send', { text: clean, destination: meta.destination, tags: meta.tags, files: [...pending.value] })
  if (clean) messages.value.push({ id: ++id, text: clean, ...meta })
  for (const file of pending.value) { const url = URL.createObjectURL(file); urls.push(url); messages.value.push({ id: ++id, text: '', attachment: { file, url }, ...meta }) }
  text.value = ''; pending.value = []; tags.value = []; menu.value = false; editingTags.value = false; suggestionsOpen.value = false
  scrollBottom(); input.value?.focus()
}
function enter(e: KeyboardEvent) { if (e.isComposing) return; e.preventDefault(); const first = suggestions.value[0]; if (first) choose(first); else send() }
function toggle() { opened.value = !opened.value; menu.value = false; suggestionsOpen.value = false; if (opened.value) nextTick(() => { input.value?.focus(); scrollBottom(false) }) }
function handleEscape(): void {
  menu.value = false
  suggestionsOpen.value = false
  editingTags.value = false
}
function toggleMenu(): void {
  menu.value = !menu.value
  suggestionsOpen.value = false
}
function showTags(): void {
  editingTags.value = true
  menu.value = false
}
function handleInput(): void {
  suggestionsOpen.value = true
  menu.value = false
}
function outside(e: MouseEvent) { if (!root.value?.contains(e.target as Node)) { menu.value = false; suggestionsOpen.value = false } }
onMounted(() => { document.addEventListener('click', outside); scrollBottom(false) })
onBeforeUnmount(() => { document.removeEventListener('click', outside); urls.forEach(url => URL.revokeObjectURL(url)) })
</script>

<template>
  <main ref="root" class="relative flex h-[410px] w-[250px] max-w-full flex-col items-center justify-between font-sans text-[#d4e4fa]" @keydown.esc="handleEscape">
    <Transition name="window">
      <section v-show="opened" class="relative flex h-[350px] w-full origin-bottom flex-col rounded-[10px] border border-[#3b4660] bg-[#051424] p-0.5" :class="{ 'outline outline-2 outline-sky-400': dragging }" @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="drop">
        <header class="flex h-8 shrink-0 items-center gap-1 border-b border-[#3b4660] px-2">
          <select v-model="target" aria-label="Чат назначения" class="max-w-[125px] cursor-pointer bg-transparent text-xs font-semibold outline-none">
            <option value="auto" class="bg-[#122131]">✦ Авто</option>
            <option v-for="chat in chats" :key="chat" :value="chat" class="bg-[#122131]">{{ chat }}</option>
          </select>
          <span v-if="target === 'auto' && (text.trim() || tags.length || pending.length)" class="min-w-0 flex-1 truncate text-[9px] text-slate-400" :title="destination">→ {{ destination }}</span>
          <button class="ml-auto grid size-6 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-white/10 hover:text-red-400" aria-label="Свернуть" @click="toggle"><Minus :size="14" /></button>
        </header>
        <div ref="list" class="messages flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain px-2 py-3" @scroll.passive="updateScroll">
          <div v-if="!messages.length" class="m-auto text-center text-xs text-slate-500"><MessageSquare class="mx-auto mb-2" :size="24" />Быстрая заметка</div>
          <TransitionGroup name="bubble">
            <article v-for="message in messages" :key="message.id" class="max-w-[85%] shrink-0 break-words px-3 py-2 text-xs leading-relaxed [overflow-wrap:anywhere]" :class="message.own ? 'self-end rounded-xl rounded-br-sm bg-[#273647]' : 'self-start rounded-xl rounded-bl-sm bg-[#3b4660]'">
              <div v-if="message.text" class="whitespace-pre-wrap">{{ message.text }}</div>
              <template v-if="message.attachment">
                <img v-if="message.attachment.file.type.startsWith('image/')" :src="message.attachment.url" :alt="message.attachment.file.name" class="mb-1 max-h-32 max-w-full rounded object-contain" @load="scrollBottom(false)" />
                <video v-else-if="message.attachment.file.type.startsWith('video/')" :src="message.attachment.url" controls preload="metadata" class="mb-1 max-h-32 w-full rounded" />
                <audio v-else-if="message.attachment.file.type.startsWith('audio/')" :src="message.attachment.url" controls preload="metadata" class="max-w-full w-36" />
                <a :href="message.attachment.url" :download="message.attachment.file.name" class="flex items-center gap-1 text-sky-300"><Download :size="12" class="shrink-0" />{{ message.attachment.file.webkitRelativePath || message.attachment.file.name }} · {{ size(message.attachment.file.size) }}</a>
              </template>
              <small v-if="message.destination" class="mt-1 block text-[9px] text-slate-400">↳ {{ message.destination }} {{ message.tags?.map(t => '#' + t).join(' ') }}</small>
            </article>
          </TransitionGroup>
        </div>
        <div class="relative shrink-0 px-1 pb-1">
          <button v-if="showDown" class="absolute -top-9 right-2 grid size-7 place-items-center rounded-full border border-[#3b4660] bg-[#122131]" aria-label="Вниз" @click="scrollBottom()"><ChevronDown :size="15" /></button>
          <div v-if="tags.length || editingTags" class="mb-1 flex items-center gap-1 overflow-x-auto py-1">
            <button v-for="tag in tags" :key="tag" class="flex shrink-0 items-center gap-1 rounded-full bg-[#1c2b3c] px-2 py-1 text-[10px] text-sky-400" @click="tags = tags.filter(t => t !== tag)">#{{ tag }} <X :size="10" /></button>
            <template v-if="editingTags"><input v-model="tagText" placeholder="#тег" class="w-16 shrink-0 rounded bg-[#122131] p-1 text-xs outline-none" @keydown.enter.prevent="commitTag" /><button aria-label="Добавить тег" @click="commitTag"><Plus :size="14" /></button></template>
          </div>
          <div v-if="pending.length" class="mb-1 max-h-20 space-y-1 overflow-auto">
            <div v-for="(file, i) in pending" :key="i" class="flex items-center gap-1 rounded-md bg-[#122131] p-1 text-[10px]"><FileText :size="14" class="shrink-0 text-sky-400" /><span class="flex-1 truncate" :title="file.name">{{ file.webkitRelativePath || file.name }} · {{ size(file.size) }}</span><button aria-label="Удалить файл" @click="pending.splice(i, 1)"><X :size="14" class="text-red-300" /></button></div>
          </div>
          <div class="relative flex items-center gap-1 rounded-[15px] border border-[#3b4660] bg-[#122131] p-1.5 focus-within:border-sky-500">
            <button class="grid size-7 shrink-0 place-items-center rounded-full text-sky-400 hover:bg-white/10" :aria-expanded="menu" aria-label="Добавить" @click="toggleMenu"><Plus :size="18" class="transition-transform" :class="{ 'rotate-45': menu }" /></button>
            <Transition name="popup"><div v-if="menu" class="absolute bottom-full left-0 z-10 mb-2 w-44 rounded-xl border border-white/15 bg-[#122131] p-1 shadow-xl">
              <button class="menu-item" @click="showTags"><Hash :size="16" />Добавить тег</button>
              <button class="menu-item" @click="pick('files')"><FileText :size="16" />Файлы</button>
              <button class="menu-item" @click="pick('media')"><Image :size="16" />Фото и видео</button>
              <button class="menu-item" @click="pick('audio')"><Music :size="16" />Аудио</button>
              <button class="menu-item" @click="pick('folder')"><Folder :size="16" />Папка</button>
            </div></Transition>
            <Transition name="popup"><div v-if="suggestions.length" class="absolute bottom-full left-0 z-10 mb-2 max-h-36 w-full overflow-auto rounded-xl border border-white/15 bg-[#122131] p-1 shadow-xl"><button v-for="value in suggestions" :key="value" class="menu-item" @click="choose(value)">{{ token?.[1] }}{{ value }}</button></div></Transition>
            <input ref="picker" type="file" multiple hidden @change="onFiles" />
            <input ref="folderPicker" type="file" webkitdirectory multiple hidden @change="onFiles" />
            <input ref="input" v-model="text" placeholder="Введите сообщение" autocomplete="off" class="min-w-0 flex-1 bg-transparent px-1 text-xs outline-none placeholder:text-slate-500" @input="handleInput" @keydown.enter="enter" />
            <button aria-label="Отправить" class="grid size-7 shrink-0 place-items-center rounded-full text-sky-400 transition hover:bg-sky-400/10 active:scale-75" @click="send"><Send :size="16" /></button>
          </div>
        </div>
      </section>
    </Transition>
    <button class="absolute bottom-0 left-1/2 grid size-11 -translate-x-1/2 place-items-center rounded-xl bg-[#397bd4] text-white transition-transform hover:-translate-y-1 active:scale-95" aria-label="Свернуть или открыть чат" :aria-expanded="opened" @click="toggle"><MessageSquare :size="22" /></button>
  </main>
</template>

<style scoped>
.menu-item { display:flex; align-items:center; gap:8px; width:100%; padding:8px; border-radius:8px; text-align:left; font-size:12px; }
.menu-item:hover { background:#ffffff15; }
.menu-item :deep(svg) { color:#4ea8ff; flex-shrink:0; }
.messages { scrollbar-width:thin; scrollbar-color:#3b4660 transparent; mask-image:linear-gradient(to bottom,transparent,#000 10px,#000 calc(100% - 10px),transparent); }
.window-enter-active,.window-leave-active { transition:transform .38s cubic-bezier(.3,.1,.3,1),clip-path .38s ease,opacity .38s; }
.window-enter-from,.window-leave-to { transform:translateY(38px) scale(.18,.06); clip-path:polygon(20% 0,80% 0,54% 100%,46% 100%); opacity:0; }
.window-enter-to,.window-leave-from { transform:none; clip-path:polygon(0 0,100% 0,100% 100%,0 100%); opacity:1; }
.popup-enter-active,.popup-leave-active,.bubble-enter-active { transition:transform .22s ease,opacity .22s ease; }
.popup-enter-from,.popup-leave-to,.bubble-enter-from { transform:translateY(8px) scale(.94); opacity:0; }
@media(prefers-reduced-motion:reduce) { *,*::before,*::after { transition:none!important; animation:none!important; } }
</style>
