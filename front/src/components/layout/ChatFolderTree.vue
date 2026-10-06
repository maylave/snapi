<script lang="ts" setup>
import ContextMenu from '@/components/UI/ContextMenu.vue'
import { useChatFolderTree } from '@/composables/sidebar/useChatFolderTree'
import { useLongPress } from '@/composables/sidebar/useDragDropItem'
import { useFolderManagement } from '@/composables/sidebar/useFolderManagement'
import { useDragDrop } from '@/composables/useDragDrop.ts'
import type { ChatFolderNode } from '@/types/chatFolder'
import type { Chat } from '@/types/message'
import { ChevronRight, Folder, FolderPlus, MoreHorizontal, Plus } from 'lucide-vue-next'
import ChatItem from './chatItem.vue'

const props = defineProps<{
  node: ChatFolderNode
  depth: number
  chats: Chat[]
  activeChatId?: string | number
}>()

// ✅ СТРОГАЯ ТИПИЗАЦИЯ СОБЫТИЙ
const emit = defineEmits<{
  select: [chat: Chat]
  delete: [id: string | number]
  'delete-folder': [id: string | number]
  rename: [id: string | number, newName: string]
  'update-chats': [chats: Chat[]]
  'add-subfolder': [parentId: string, name: string]
  'add-chat-here': [folderId: string]
  'folder-longpress': [e: Event, id: string]
  contextmenu: [e: Event, chat: Chat]
}>()

const {
  isExpanded,
  isCreatingSubfolder,
  newSubfolderName,
  subfolderInput,
  isRenamingFolder,
  renameInputValue,
  renameInputRef,
  renamingChatId,
  contextMenu,
  resolvedChats,
  contextMenuItems,
  toggle,
  startCreateSubfolder,
  confirmCreateSubfolder,
  startRenameFolder,
  confirmRenameFolder,
  handleContextMenu,
  closeContextMenu,
  handleChildRename,
  handleChildDelete,
  handleChildSelect,
} = useChatFolderTree(props, emit)

const { elementRef: folderElementRef, isPressed, handlers } = useLongPress((e) => {
  emit('folder-longpress', e as Event, props.node.id)
}, 500)

const { onDragStart, onDragEnd, onDragOver, draggedItem } = useDragDrop()
const { handleMoveItem } = useFolderManagement()

const handleAddChatClick = (e: MouseEvent) => {
  e.stopPropagation()
  emit('add-chat-here', props.node.id)
}

const onDrop = async () => {
  if (draggedItem.value) {
    await handleMoveItem(draggedItem.value, props.node.id)
    onDragEnd()
  }
}
</script>

<template>
  <div class="mb-0.5" @dragover.prevent.stop="onDragOver" @drop.prevent.stop="onDrop">
    
    <button
      ref="folderElementRef"
      draggable="true"
      @dragstart.stop="onDragStart($event, { type: 'folder', id: node.id })"
      @dragend="onDragEnd"
      
      @click="toggle"
      @contextmenu.prevent="handleContextMenu($event, { type: 'folder', id: node.id })"
      
      @pointerdown="handlers.onPointerdown"
      @pointerup="handlers.onPointerup"
      @pointerleave="handlers.onPointerleave"
      @pointercancel="handlers.onPointercancel"
      
      class="w-full flex items-center px-2 py-2 rounded-lg text-sm transition-all duration-200 group relative overflow-hidden gap-3 select-none"
      :class="[
        isExpanded ? 'bg-white/5 text-sky-100' : 'text-sky-200/80 hover:bg-white/5 hover:text-sky-100',
        isPressed ? 'shake-animation scale-[0.98] brightness-90 bg-sky-500/10 border-sky-500/30' : ''
      ]"
      :style="{ paddingLeft: `${8 + depth * 16}px` }"
    >
      <ChevronRight
        class="w-3.5 h-3.5 shrink-0 transition-transform duration-200 text-sky-400/70 group-hover:text-sky-300"
        :class="{ 'rotate-90': isExpanded }"
      />
      <Folder
        class="w-4 h-4 shrink-0 transition-colors duration-200"
        :class="isExpanded ? 'text-sky-400' : 'text-sky-400/70 group-hover:text-sky-300'"
      />

      <template v-if="isRenamingFolder">
        <input
          ref="renameInputRef"
          v-model="renameInputValue"
          type="text"
          class="flex-1 bg-frame-800 text-sky-100 text-sm rounded px-2 py-0.5 focus:outline-none focus:ring-1 focus:ring-sky-500/50 border border-sky-500/30"
          @keydown.enter="confirmRenameFolder"
          @keydown.esc="isRenamingFolder = false"
          @blur="confirmRenameFolder"
          @click.stop
        />
      </template>
      <span v-else class="truncate flex-1 text-left font-medium">{{ node.name }}</span>

      <span class="text-[10px] text-sky-400/50 font-mono mr-1 tabular-nums">
        {{ node.chatIds.length + node.children.length }}
      </span>

      <div class="hidden group-hover:flex items-center shrink-0 ml-1 gap-0.5">
        <button
          @click.stop="handleAddChatClick"
          class="p-1.5 rounded-md hover:bg-sky-500/20 text-sky-400/60 hover:text-sky-200 transition-colors"
          title="Добавить чат в папку"
        >
          <Plus class="w-3.5 h-3.5" />
        </button>

        <button
          @click.stop="handleContextMenu($event, { type: 'folder', id: node.id })"
          class="p-1.5 rounded-md hover:bg-sky-500/20 text-sky-400/60 hover:text-sky-200 transition-colors"
          title="Меню"
        >
          <MoreHorizontal class="w-3.5 h-3.5" />
        </button>
      </div>
    </button>

    <div v-show="isExpanded" class="relative">
      <div
        class="absolute left-0 top-0 bottom-0 w-px bg-gradient-to-b from-sky-500/20 to-transparent"
        :style="{ marginLeft: `${8 + depth * 16 + 8}px` }"
      ></div>

      <div
        v-if="isCreatingSubfolder"
        class="flex items-center gap-2 px-2 py-2 relative z-10"
        :style="{ paddingLeft: `${8 + (depth + 1) * 16}px` }"
      >
        <FolderPlus class="w-4 h-4 shrink-0 text-sky-400" />
        <input
          ref="subfolderInput"
          v-model="newSubfolderName"
          type="text"
          placeholder="Название папки..."
          class="flex-1 bg-frame-800 text-sky-100 placeholder-sky-500/40 text-sm rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-sky-500/50 border border-sky-500/30 shadow-sm"
          @keydown.enter="confirmCreateSubfolder"
          @keydown.esc="isCreatingSubfolder = false"
          @blur="confirmCreateSubfolder"
        />
      </div>

      <!-- ✅ СТРОГАЯ ТИПИЗАЦИЯ СОБЫТИЙ -->
      <ChatFolderTree
        v-for="child in node.children"
        :key="child.id"
        :node="child"
        :depth="depth + 1"
        :chats="chats"
        :active-chat-id="activeChatId"
        @select="handleChildSelect"
        @delete="handleChildDelete"
        @delete-folder="(id: string | number) => emit('delete-folder', id)"
        @add-subfolder="(parentId: string, name: string) => emit('add-subfolder', parentId, name)"
        @add-chat-here="(folderId: string) => emit('add-chat-here', folderId)"
        @rename="(id: string | number, newName: string) => emit('rename', id, newName)"
        @update-chats="(chats: Chat[]) => emit('update-chats', chats)"
        @folder-longpress="(e: Event, id: string) => emit('folder-longpress', e, id)"
        @contextmenu="(e: Event, chat: Chat) => emit('contextmenu', e, chat)" 
      />

      <div
        :style="{ paddingLeft: `${8 + (depth + 1) * 16}px` }"
        class="space-y-1 pr-2 pb-2 relative z-10"
      >
        <!-- ✅ СТРОГАЯ ТИПИЗАЦИЯ СОБЫТИЙ -->
        <ChatItem
          v-for="chat in resolvedChats"
          :key="chat.id"
          :chat="chat"
          :folder-id="node.id"
          :is-active="String(chat.id) === String(activeChatId)"
          :is-renaming-requested="String(chat.id) === String(renamingChatId)"
          @select="handleChildSelect"
          @delete="handleChildDelete"
          @rename="handleChildRename"
          @contextmenu="(e: Event) => emit('contextmenu', e, chat)" 
        />
      </div>
    </div>

    <!-- Встроенное меню папки (оставляем без изменений) -->
    <ContextMenu
      :visible="contextMenu.visible"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :items="contextMenuItems"
      @close="closeContextMenu"
    />
  </div>
</template>

<style scoped>
.shake-animation {
  animation: shake 0.5s cubic-bezier(.36,.07,.19,.97) infinite;
  transform-origin: center;
}

@keyframes shake {
  0%, 100% { transform: translateX(0) scale(0.98); }
  10%, 30%, 50%, 70%, 90% { transform: translateX(-2px) scale(0.98); }
  20%, 40%, 60%, 80% { transform: translateX(2px) scale(0.98); }
}
</style>