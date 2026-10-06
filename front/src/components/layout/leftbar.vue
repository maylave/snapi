<script lang="ts" setup>
import ChatFolderTree from '@/components/layout/ChatFolderTree.vue'
import { useChatSidebar } from '@/composables/sidebar/useChatSidebar'
import { useDragDrop } from '@/composables/useDragDrop.ts'
import type { Chat } from '@/types/message'
import { onMounted, onUnmounted, ref } from 'vue'
import ChatItem from './chatItem.vue'

const props = defineProps<{
  items: Chat[]
  activeChatId?: string | number
  loading?: boolean
  collapsed?: boolean
}>()

const emit = defineEmits<{
  (e: 'select', chat: Chat): void
  (e: 'create', chat: Chat): void
  (e: 'delete', id: string | number): void
  (e: 'update-chats', chats: Chat[]): void
  (e: 'update:collapsed', value: boolean): void
}>()

const {
  searchQuery,
  isCreatingRootFolder,
  newRootFolderName,
  rootFolderInput,
  folders,
  ungroupedItems,
  filteredCount,
  toggleCollapsed,
  handleCreateChat,
  handleDeleteChat,
  startCreateRootFolder,
  confirmCreateRootFolder,
  cancelCreateRootFolder,
  handleAddSubfolder,
  handleAddChatInFolder,
  handleDeleteFolder,
  handleRenameFolder,
  handleMoveItem,
  handleRenameChat,
  startRenameChat,
  renamingChatId,
} = useChatSidebar(props, emit)

const { onDragOver, onDragEnd, draggedItem } = useDragDrop()

const onRootDrop = async () => {
  if (draggedItem.value) {
    await handleMoveItem(draggedItem.value, null)
    onDragEnd()
  }
}

// === ЛОГИКА КОНТЕКСТНОГО МЕНЮ ===
const contextMenu = ref({
  visible: false,
  x: 0,
  y: 0,
  chat: null as Chat | null
})

const handleContextMenu = (e: Event, chat: Chat) => {
  e.preventDefault()
  e.stopPropagation()
  
  let x = 0
  let y = 0

  if ('clientX' in e) {
    x = (e as MouseEvent).clientX
    y = (e as MouseEvent).clientY
  } else if ('touches' in e && (e as TouchEvent).touches.length > 0) {
   
    x = (e as TouchEvent).touches[0]!.clientX
    y = (e as TouchEvent).touches[0]!.clientY
  } else {
    x = window.innerWidth / 2
    y = window.innerHeight / 2
  }

  contextMenu.value = {
    visible: true,
    x: Math.min(x, window.innerWidth - 180),
    y: Math.min(y, window.innerHeight - 100),
    chat
  }
}

const closeContextMenu = () => {
  if (contextMenu.value.visible) {
    contextMenu.value.visible = false
  }
}

const onRenameFromMenu = () => {
  if (contextMenu.value.chat) {
    startRenameChat(contextMenu.value.chat.id)
  }
  closeContextMenu()
}

const onDeleteFromMenu = () => {
  if (contextMenu.value.chat) {
    handleDeleteChat(contextMenu.value.chat.id)
  }
  closeContextMenu()
}

onMounted(() => {
  document.addEventListener('pointerdown', closeContextMenu)
  document.addEventListener('scroll', closeContextMenu, { capture: true })
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', closeContextMenu)
  document.removeEventListener('scroll', closeContextMenu, { capture: true })
})
</script>

<template>
  <div
    class=" h-screen flex-shrink-0 transition-[width] duration-300 ease-in-out liquid-glass relative z-25"
    :class="collapsed ? 'w-0' : 'w-75'"
  >
    <button
      @click="toggleCollapsed"
      class="absolute top-1/2 -right-8 -translate-y-1/2 z-30 w-10 h-10 rounded-xl shadow-lg flex border border-white/10 bg-accent/10 items-center justify-center text-sky-600 hover:text-white hover:bg-black-700/10 hover:border-white-500/30 transition-all duration-200 group backdrop-blur-lg"
      :title="collapsed ? 'Развернуть' : 'Свернуть'"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        class="h-4 w-4 transition-transform duration-300"
        :class="{ 'rotate-180': collapsed }"
        viewBox="0 0 20 20"
        fill="currentColor"
      >
        <path fill-rule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clip-rule="evenodd" />
      </svg>
    </button>

    <aside
      class="absolute inset-y-0 left-0 h-screen w-70 flex flex-col overflow-hidden transition-opacity duration-300"
      :class="collapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'"
    >
      <div class="p-3 border-b border-white/[0.06] relative">
        <div class="relative group">
          <div class="absolute -inset-px rounded-xl bg-sky-500/10 blur-md opacity-0 group-focus-within:opacity-100 transition-opacity duration-500 pointer-events-none" />
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-sky-400 transition-all duration-300 group-focus-within:scale-110" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clip-rule="evenodd" />
          </svg>
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Поиск чатов..."
            class="w-full bg-white/[0.04] hover:bg-white/[0.06] focus:bg-white/[0.08] text-slate-200 placeholder-white/25 text-sm rounded-xl pl-9 pr-3 py-2.5 border border-white/[0.08] focus:border-sky-500/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] focus:outline-none focus:ring-1 focus:ring-sky-500/20 transition-all duration-300 ease-out"
          />
          <button
            v-if="searchQuery"
            @click="searchQuery = ''"
            class="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-white/20 hover:text-white/60 hover:bg-white/10 transition-all duration-200 opacity-0 group-hover:opacity-100"
          >
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <nav
        class="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar"
        @dragover.prevent="onDragOver"
        @drop.prevent="onRootDrop"
      >
        <div v-if="loading" class="space-y-2 px-1">
          <div v-for="i in 5" :key="i" class="bg-frame-800/50 rounded-lg animate-pulse h-16"></div>
        </div>

        <template v-else>
          <div v-if="isCreatingRootFolder" class="flex items-center gap-1.5 px-2 py-1.5">
            <svg class="w-4 h-4 shrink-0 text-sky-400/70" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
            <input
              ref="rootFolderInput"
              v-model="newRootFolderName"
              type="text"
              placeholder="Название папки"
              class="flex-1 bg-frame-800/60 text-sky-100 placeholder-sky-400/30 text-sm rounded-md px-2 py-1 focus:outline-none focus:ring-1 focus:ring-sky-500/40 border border-white/10"
              @keydown.enter="confirmCreateRootFolder"
              @keydown.esc="cancelCreateRootFolder"
              @blur="confirmCreateRootFolder"
            />
          </div>

      
          <ChatFolderTree
            v-for="folder in folders ?? []"
            :key="folder.id"
            :node="folder"
            :depth="0"
            :chats="items"
            :active-chat-id="activeChatId ? String(activeChatId) : undefined"
            @select="(chat: Chat) => emit('select', chat)"
            @add-subfolder="handleAddSubfolder"
            @add-chat-here="handleAddChatInFolder"
            @delete="handleDeleteChat"
            @rename="(id: string | number, newName: string) => handleRenameFolder(String(id), newName)"
            @delete-folder="(id: string | number) => handleDeleteFolder(String(id))"
            @contextmenu="(e: Event, chat: Chat) => handleContextMenu(e, chat)"
          />

          <div
            v-if="ungroupedItems.length === 0 && (folders?.length ?? 0) === 0 && !isCreatingRootFolder"
            class="flex flex-col items-center justify-center h-40 text-sky-400/40 text-sm px-4 text-center"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8 mb-2 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            <p v-if="searchQuery">Ничего не найдено</p>
            <p v-else>Список чатов пуст</p>
          </div>

          <TransitionGroup name="list" tag="div" class="space-y-1">
           
            <ChatItem
              v-for="item in ungroupedItems"
              :key="item.id"
              :chat="item"
              :is-active="item.id === activeChatId"
              @select="(chat: Chat) => emit('select', chat)"
              @delete="handleDeleteChat"
              :is-renaming-requested="String(item.id) === String(renamingChatId)"
              @rename="handleRenameChat"
              @contextmenu="(e: Event) => handleContextMenu(e, item)"
            />
          </TransitionGroup>
        </template>
      </nav>

      <div class="p-3 border-t border-white/[0.08] flex gap-3 relative overflow-hidden">
        <div class="absolute inset-0 opacity-[0.03] pointer-events-none"></div>

        <button
          @click="startCreateRootFolder"
          :disabled="loading"
          class="group relative w-full py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-white/[0.15] text-slate-300 hover:text-white font-medium text-sm tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-all duration-300 ease-out active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none"
        >
          <div class="absolute -inset-px rounded-xl bg-indigo-500/20 blur-md opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
          <span class="relative flex items-center justify-center gap-2">
            <svg class="w-4 h-4 text-indigo-400 group-hover:text-indigo-300 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 13h6m-3-3v6m-7 4h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span>{{ loading ? 'Создание...' : 'Папка' }}</span>
          </span>
        </button>

        <button
          @click="handleCreateChat"
          :disabled="loading"
          class="group relative w-full py-2.5 rounded-xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] hover:from-white/[0.12] hover:to-white/[0.05] border border-white/[0.1] hover:border-white/[0.2] text-slate-200 hover:text-white font-semibold text-sm tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-all duration-300 ease-out active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none"
        >
          <div class="absolute -inset-px rounded-xl bg-cyan-500/15 blur-lg opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none mix-blend-screen" />
          <span class="relative flex items-center justify-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-cyan-400 group-hover:text-cyan-300 group-hover:rotate-90 transition-all duration-300" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clip-rule="evenodd" />
            </svg>
            <span>{{ loading ? 'Создание...' : 'Новый чат' }}</span>
          </span>
        </button>
      </div>
    </aside>


    <Teleport to="body">
      <Transition name="fade-scale">
        <div
          v-if="contextMenu.visible"
          class="fixed z-[100] min-w-[160px] py-1.5 bg-[#1a1b1e]/95 border border-white/10 rounded-xl shadow-2xl backdrop-blur-xl flex flex-col"
          :style="{ top: `${contextMenu.y}px`, left: `${contextMenu.x}px` }"
          @contextmenu.prevent
        >
          <button
            @click.stop="onRenameFromMenu"
            class="w-full text-left px-4 py-2 text-sm text-sky-100 hover:bg-white/10 transition-colors flex items-center gap-2"
          >
            <svg class="w-4 h-4 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
            </svg>
            Переименовать
          </button>
          
          <div class="h-px w-full bg-white/10 my-1"></div>
          
          <button
            @click.stop="onDeleteFromMenu"
            class="w-full text-left px-4 py-2 text-sm text-red-400 hover:bg-red-400/10 transition-colors flex items-center gap-2"
          >
            <svg class="w-4 h-4 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            Удалить
          </button>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.list-move,
.list-enter-active,
.list-leave-active {
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.list-enter-from {
  opacity: 0;
  transform: translateY(-20px) scale(0.95);
}

.list-leave-to {
  opacity: 0;
  transform: translateX(-30px) scale(0.95);
  position: absolute;
  width: 100%;
}

.list-leave-active {
  position: absolute;
}

.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.custom-scrollbar::-webkit-scrollbar-track {
  background: rgba(0, 0, 0, 0.2);
  border-radius: 8px;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
  background: linear-gradient(180deg, rgba(56, 189, 248, 0.4) 0%, rgba(56, 189, 248, 0.2) 100%);
  border-radius: 8px;
  border: 1px solid transparent;
  background-clip: padding-box;
}

.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background: linear-gradient(180deg, rgba(56, 189, 248, 0.6) 0%, rgba(56, 189, 248, 0.4) 100%);
}

@keyframes shimmer {
  0% {
    background-position: -1000px 0;
  }
  100% {
    background-position: 1000px 0;
  }
}

.animate-pulse {
  animation: shimmer 2s infinite linear;
  background: linear-gradient(
    90deg,
    rgba(30, 41, 59, 0.4) 0%,
    rgba(56, 189, 248, 0.1) 50%,
    rgba(30, 41, 59, 0.4) 100%
  );
  background-size: 1000px 100%;
}

.fade-scale-enter-active,
.fade-scale-leave-active {
  transition: opacity 0.2s, transform 0.2s;
}
.fade-scale-enter-from,
.fade-scale-leave-to {
  opacity: 0;
  transform: scale(0.95);
}
</style>