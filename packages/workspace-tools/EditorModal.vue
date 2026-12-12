<!-- src/components/editor/EditorModal.vue -->
<script setup lang="ts">
import { computed } from "vue";
import {
  Check,
  ChevronDown,
  Send,
  SlidersHorizontal,
  SpellCheck,
  X as XIcon,
} from "lucide-vue-next";
import BlockRenderer from "@/components/editor/BlockRenderer.vue";
import EditorContextMenu from "@/components/editor/EditorContextMenu.vue";
import EditorToolbar from "@/components/editor/toolbar/EditorToolbar.vue";
import type { EditorBlock } from "@/types/editor.types";

import { useEditorModal } from "@/composables/useEditorModal";

const props = withDefaults(defineProps<{ isOpen?: boolean }>(), {
  isOpen: false,
});

const emit = defineEmits<{
  (e: "close"): void;
  (e: "save", content: EditorBlock[]): void;
}>();

const isOpenRef = computed(() => props.isOpen);

const {
  blocks,
  focusedId,
  fileInput,
  sheetRef,
  isDragging,
  isToolbarCollapsed,
  currentTheme,
  contextMenu,
  currentBlock,
  canSend,
  sendError,
  isChecking,
  issues,
  lastReport,
  closeModal,
  insertBlocksAfter,
  removeBlock,
  onPicked,
  onDragOver,
  onDragLeave,
  onDrop,
  onPaste,
  openContextMenu,
  handleFormat,
  handleSendToChat,
  applySuggestion,
  autoFixAllBlocks,
  createText,
} = useEditorModal(isOpenRef, emit);
</script>

<template>
  <Transition
    enter-active-class="transition duration-250 ease-[cubic-bezier(0.16,1,0.3,1)]"
    leave-active-class="transition duration-200 ease-in"
    enter-from-class="opacity-0 scale-98 translate-y-2"
    leave-to-class="opacity-0 scale-98 translate-y-2"
  >
    <div
      :data-editor-theme="currentTheme"
      class="fixed inset-0 flex items-center justify-center p-4 backdrop-blur-(--editor-overlay-blur) md:p-10"
      @click.self="closeModal"
    >
      <div
        class="relative flex h-auto min-h-[220px] max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-(--editor-sheet-radius) border border-(--editor-border) bg-(--editor-sheet-bg) shadow-2xl transition-all duration-300"
      >
        <!-- Сворачиваемая шапка с инструментами -->
        <Transition
          enter-active-class="transition-all duration-200 ease-out"
          leave-active-class="transition-all duration-150 ease-in"
          enter-from-class="opacity-0 -translate-y-4 max-h-0"
          leave-to-class="opacity-0 -translate-y-4 max-h-0"
        >
          <EditorToolbar
            v-if="!isToolbarCollapsed"
            :current-theme="currentTheme"
            :current-highlight="currentBlock?.highlight"
            @format="handleFormat"
            @collapse="isToolbarCollapsed = true"
          />
        </Transition>

        <!-- Плавающие кнопки управления -->
        <Transition
          enter-active-class="transition duration-200 ease-out"
          leave-active-class="transition duration-150 ease-in"
          enter-from-class="opacity-0 -translate-y-2"
          leave-to-class="opacity-0 -translate-y-2"
        >
          <div
            v-if="isToolbarCollapsed"
            class="absolute top-3 right-4 z-30 flex items-center gap-1.5"
          >
            <button
              type="button"
              title="Показать панель инструментов (Ctrl+\)"
              class="flex items-center gap-1.5 rounded-full border border-(--editor-border) bg-(--toolbar-bg) px-3 py-1.5 text-xs font-medium text-on-surface-variant shadow-lg backdrop-blur-xl transition-all hover:border-accent/40 hover:text-on-surface"
              @click="isToolbarCollapsed = false"
            >
              <SlidersHorizontal class="size-3.5 text-accent" />
              <span>Инструменты</span>
              <ChevronDown class="size-3.5 opacity-70" />
            </button>
            <button
              type="button"
              title="Закрыть (Esc)"
              class="flex size-7 items-center justify-center rounded-full border border-(--editor-border) bg-(--toolbar-bg) text-on-surface-variant hover:text-on-surface"
              @click="closeModal"
            >
              <XIcon class="size-3.5" />
            </button>
          </div>
        </Transition>

        <!-- Рабочая область -->
        <div
          class="relative flex min-h-[160px] flex-1 flex-col overflow-hidden"
          @dragover.prevent="onDragOver"
          @dragleave="onDragLeave"
          @drop.prevent="onDrop"
          @paste="onPaste"
          @contextmenu.prevent="openContextMenu($event)"
        >
          <!-- Панель орфографии -->
          <Transition
            enter-active-class="transition duration-200 ease-out"
            leave-active-class="transition duration-150 ease-in"
            enter-from-class="opacity-0 -translate-y-2"
            leave-to-class="opacity-0 -translate-y-2"
          >
            <div
              v-if="issues.length > 0 || lastReport || isChecking"
              class="mx-8 mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-(--editor-border) bg-black/30 px-4 py-2 text-xs backdrop-blur-md"
            >
              <SpellCheck class="size-4 text-accent shrink-0" />
              <span
                v-if="isChecking"
                class="text-on-surface-variant animate-pulse"
              >
                Проверяем орфографию и пунктуацию…
              </span>
              <span
                v-else-if="lastReport"
                class="text-emerald-400 font-medium flex items-center gap-1"
              >
                <Check class="size-3.5" /> {{ lastReport }}
              </span>
              <template v-else>
                <span class="text-on-surface-variant mr-1">
                  Найдены опечатки ({{ issues.length }}):
                </span>
                <div
                  v-for="issue in issues"
                  :key="issue.id"
                  class="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1"
                >
                  <span class="line-through text-rose-300">{{
                    issue.word
                  }}</span>
                  <span class="text-on-surface-variant/50">→</span>
                  <button
                    v-for="sug in issue.suggestions.slice(0, 3)"
                    :key="sug"
                    type="button"
                    class="rounded bg-accent/20 px-1.5 py-0.5 font-medium text-accent hover:bg-accent hover:text-white transition-colors cursor-pointer"
                    @click="applySuggestion(blocks, issue, sug)"
                  >
                    {{ sug }}
                  </button>
                </div>
                <button
                  type="button"
                  class="ml-auto rounded-lg bg-accent px-2.5 py-1 font-medium text-white hover:brightness-110 transition-all cursor-pointer"
                  @click="autoFixAllBlocks(blocks)"
                >
                  Исправить всё
                </button>
              </template>
            </div>
          </Transition>

          <div
            class="editor-scroll flex-1 overflow-y-auto px-8 pt-7 pb-16 md:px-14"
          >
            <div
              ref="sheetRef"
              class="mx-auto flex max-w-(--editor-sheet-max-width) flex-col gap-1.5"
            >
              <BlockRenderer
                v-for="(block, i) in blocks"
                :key="block.id"
                :model-value="block"
                @update:model-value="blocks[i] = $event"
                @focus="focusedId = block.id"
                @remove="removeBlock(block.id)"
                @insert-after="insertBlocksAfter(block.id, createText())"
                @open-menu="openContextMenu($event, block.id)"
              />
            </div>
          </div>

          <p v-if="sendError" role="alert" class="px-8 pb-4 text-sm text-rose-400">{{ sendError }}</p>
          <button
            type="button"
            title="Отправить в чат (Ctrl+Enter)"
            :disabled="!canSend"
            class="editor-send-btn absolute right-5 bottom-4 z-30 flex size-11 items-center justify-center rounded-full transition-all duration-300"
            :class="
              canSend
                ? 'editor-send-active hover:scale-110 active:scale-95 cursor-pointer'
                : 'bg-white/5 text-white/30 cursor-not-allowed'
            "
            @click="handleSendToChat"
          >
            <Send
              class="size-4 transform transition-transform duration-200"
              :class="{ 'translate-x-[1px] rotate-12': canSend }"
            />
          </button>

          <!-- Оверлей Drag & Drop -->
          <Transition
            enter-active-class="transition-opacity duration-150"
            leave-active-class="transition-opacity duration-150"
            enter-from-class="opacity-0"
            leave-to-class="opacity-0"
          >
            <div
              v-if="isDragging"
              class="pointer-events-none absolute inset-3 grid place-items-center rounded-(--editor-sheet-radius) border-2 border-dashed border-accent/40 bg-accent/5 text-(length:--font-size-body-md) text-on-surface-variant"
            >
              Отпустите, чтобы вставить файлы
            </div>
          </Transition>
        </div>

        <EditorContextMenu
          :is-open="contextMenu.isOpen"
          :x="contextMenu.x"
          :y="contextMenu.y"
          :current-highlight="currentBlock?.highlight"
          @close="contextMenu.isOpen = false"
          @format="handleFormat"
        />

        <input
          ref="fileInput"
          type="file"
          multiple
          class="hidden"
          @change="onPicked"
        />
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.editor-send-active {
  background: var(--input-send-bg, var(--color-accent, #38bdf8));
  color: var(--input-send-text, #fff);
  box-shadow: 0 0 18px var(--input-send-glow, var(--color-accent, #38bdf8));
}
.editor-send-active:hover {
  background: var(--input-send-bg-hover, #7dd3fc);
}
</style>
