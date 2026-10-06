<script lang="ts" setup>
import { useLongPress } from '@/composables/sidebar/useDragDropItem'
import { useDragDrop } from '@/composables/useDragDrop'
import type { Chat } from '@/types/message'
import { nextTick, ref, watch } from 'vue'

const props = defineProps<{
  chat: Chat
  isActive: boolean
  isRenamingRequested?: boolean
  folderId?: string
}>()

const emit = defineEmits<{
  select: [chat: Chat]
  delete: [id: string | number]
  rename: [id: string | number, newName: string]
  contextmenu: [e: Event]
}>()

const isDeleting = ref(false)
const isHovered = ref(false)
const isRenaming = ref(false)
const newTitle = ref('')
const renameInputRef = ref<HTMLInputElement | null>(null)

// Правый клик и долгое нажатие
const onRightClick = (e: Event) => emit('contextmenu', e)
const { elementRef, isPressed, handlers } = useLongPress((e) => emit('contextmenu', e), 500)

const { onDragStart, onDragEnd } = useDragDrop()

const startRename = async () => {
  isRenaming.value = true
  newTitle.value = props.chat.title
  await nextTick()
  if (renameInputRef.value) {
    renameInputRef.value.focus()
    renameInputRef.value.select()
  }
}

const confirmRename = (e?: Event) => {
  if (e) e.stopPropagation()
  
  const title = newTitle.value.trim()
  // Если пользователь случайно стер все символы, возвращаем старое имя
  const finalTitle = title || props.chat.title
  
  // ВСЕГДА отправляем событие, даже если текст не поменялся.
  // Это сигнал родительскому компоненту сбросить статус редактирования.
  emit('rename', props.chat.id, finalTitle)
  
  isRenaming.value = false
}

const cancelRename = (e?: Event) => {
  if (e) e.stopPropagation()
  
  // При отмене (Esc) отправляем исходное имя, чтобы закрыть инпут в родителе
  emit('rename', props.chat.id, props.chat.title)
  
  isRenaming.value = false
  newTitle.value = ''
}

// Слушаем команду на переименование из родителя
watch(
  () => props.isRenamingRequested,
  (val) => {
    if (val && !isRenaming.value) startRename()
  },
  { immediate: true }
)

const handleDelete = async () => {
  if (isDeleting.value) return
  isDeleting.value = true
  setTimeout(() => emit('delete', props.chat.id), 300)
}
</script>

<template>
  <Transition name="slide-fade" mode="out-in">
    <div
      v-if="!isDeleting"
      class="group relative w-full mb-1.5"
      @mouseenter="isHovered = true"
      @mouseleave="isHovered = false"
    >
      <div
        class="absolute inset-0 rounded-xl transition-all duration-300 pointer-events-none rounded-l-lg"
        :class="isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'"
        :style="{
          background: isActive
            ? 'linear-gradient(90deg, rgba(56, 189, 248, 0.08) 0%, rgba(56, 189, 248, 0.02) 100%)'
            : 'linear-gradient(90deg, rgba(255, 255, 255, 0.03) 0%, transparent 100%)',
        }"
      ></div>

      <div
        ref="elementRef"
        draggable="true"
        @dragstart.stop="onDragStart($event, { type: 'chat', id: String(chat.id), sourceFolderId: folderId || null })"
        @dragend="onDragEnd"
        
        @pointerdown="handlers.onPointerdown"
        @pointerup="handlers.onPointerup"
        @pointerleave="handlers.onPointerleave"
        @pointercancel="handlers.onPointercancel"
        @contextmenu.prevent.stop="onRightClick" 
        
        class="relative flex items-center gap-3 px-3 py-0.5 rounded-xl transition-all duration-200 cursor-pointer border rounded-l-lg select-none"
        :class="[
          isActive ? 'border-sky-500/20 shadow-[0_0_15px_rgba(56,189,248,0.05)]' : 'border-transparent hover:border-white/5 hover:bg-white/[0.02]',
          isPressed ? 'pressing-effect shake-animation scale-[0.98]' : ''
        ]"
        @click="!isRenaming && emit('select', chat)"
      >
        <div
          class="w-7.5 h-7.5 rounded-lg flex items-center justify-center shrink-0 transition-all duration-300 border"
          :class="isActive ? 'bg-sky-500/20 text-sky-300 border-sky-400/30' : 'bg-frame-800/50 text-sky-400/30 border-white/5'"
        >
          <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
            <path d="M2 5a2 2 0 012-2h7a2 2 0 012 2v4a2 2 0 01-2 2H9l-3 3v-3H4a2 2 0 01-2-2V5z" />
            <path d="M15 7v2a4 4 0 01-4 4H9.828l-1.766 1.767c.28.149.599.233.938.233h2l3 3v-3h2a2 2 0 002-2V9a2 2 0 00-2-2h-1z" />
          </svg>
        </div>

        <div class="flex-1 min-w-0 pr-6">
          <template v-if="isRenamingRequested || isRenaming">
            <input
              ref="renameInputRef"
              v-model="newTitle"
              type="text"
              class="w-full bg-frame-800 text-sky-100 text-sm rounded px-2 py-0.5 focus:outline-none focus:ring-1 focus:ring-sky-500/50 border border-sky-500/30 font-medium truncate"
              @keydown.enter.prevent.stop="confirmRename"
              @keydown.esc.prevent.stop="cancelRename"
              @blur="confirmRename"
              @click.stop
              @mousedown.stop
              @pointerdown.stop
            />
          </template>
          <template v-else>
            <div class="font-medium text-sm truncate" :class="isActive ? 'text-sky-100' : 'text-sky-50/90'">{{ chat.title }}</div>
            <div class="text-xs truncate mt-0.5" :class="isActive ? 'text-sky-200/80' : 'text-slate-400/50'">{{ chat.lastMessage || 'Нет сообщений' }}</div>
          </template>
        </div>
      </div>

      <!-- Кнопка удаления -->
      <Transition name="fade-scale">
        <button
          v-if="isHovered && !isActive && !isRenaming && !isPressed"
          @click.stop="handleDelete"
          class="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-400/10 transition-all z-10"
        >
          <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
          </svg>
        </button>
      </Transition>
    </div>
  </Transition>
</template>

<style scoped>
/* Ваши стили остаются без изменений */
.pressing-effect { background-color: rgba(56, 189, 248, 0.15) !important; border-color: rgba(56, 189, 248, 0.4) !important; box-shadow: 0 0 20px rgba(56, 189, 248, 0.2); }
.shake-animation { animation: shake 0.5s cubic-bezier(.36,.07,.19,.97) infinite; transform-origin: center; }
@keyframes shake { 0%, 100% { transform: translateX(0) scale(0.98); } 20%, 60% { transform: translateX(2px) scale(0.98); } 40%, 80% { transform: translateX(-2px) scale(0.98); } }
.slide-fade-enter-active, .slide-fade-leave-active { transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); }
.slide-fade-enter-from { opacity: 0; transform: translateY(-10px); }
.slide-fade-leave-to { opacity: 0; transform: translateX(-20px); position: absolute; width: 100%; }
.fade-scale-enter-active { transition: all 0.2s ease-out; }
.fade-scale-leave-active { transition: all 0.15s ease-in; }
.fade-scale-enter-from { opacity: 0; transform: translate(-50%, -50%) scale(0.8); }
.fade-scale-leave-to { opacity: 0; transform: translate(-50%, -50%) scale(1.1); }
</style>