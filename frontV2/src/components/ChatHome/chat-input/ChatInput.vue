<!-- src/components/ChatHome/chat-input/ChatInput.vue -->
<script setup lang="ts">
import { Plus, X as XIcon, Send, Check, Maximize2 } from "lucide-vue-next";
import AttachmentPicker from "@/components/ui/AttachmentPicker.vue";
import { useChatInput } from "@/composables/useChatInput";
import { useMessagesStore } from "@/stores/messages";
import type { ChatAttachment } from "@/config/chatInput";

const props = defineProps<{
  modelValue: string;
  placeholder?: string;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
  send: [payload: { text: string; attachments: ChatAttachment[] }];
  "upload-files": [files: File[]];
}>();

const messagesStore = useMessagesStore();

const openAdvancedEditor = () => {
  messagesStore.openEditor(props.modelValue);
  emit("update:modelValue", "");
};

const {
  textareaRef,
  fileInputRef,
  plusBtnRef,
  acceptTypes,
  showBigPicker,
  attachments,
  isDraggingOver,
  activeCreator,
  creatorInput,
  creatorMeta,
  isMenuOpen,
  isPlusActive,
  canSend,
  fullAttachmentItems,
  onFilesSelected,
  onPaste,
  onDrop,
  confirmCreator,
  removeAttachment,
  handlePlusAction,
  onInput,
  handleSend,
  getAttachmentIcon,
} = useChatInput({
  modelValue: () => props.modelValue,
  onUpdateModelValue: (val) => emit("update:modelValue", val),
  onSend: (payload) => emit("send", payload),
  onUploadFiles: (files) => emit("upload-files", files),
});
</script>

<template>
  <div
    class="w-full mx-auto px-4 pb-6 mt-auto shrink-0 flex flex-col justify-end relative"
    @dragover.prevent="isDraggingOver = true"
    @dragleave.prevent="isDraggingOver = false"
    @drop.prevent="onDrop"
  >
    <!-- 1. БЛОК НАД ИНПУТОМ: Конструктор для Кода / Списка / Ссылки -->
    <Transition name="picker">
      <div
        v-if="activeCreator"
        class="mb-3 p-3 rounded-2xl border backdrop-blur-xl flex flex-col gap-2 shadow-xl z-20 relative"
        style="
          background: var(--menu-bg, rgba(15, 23, 42, 0.85));
          border-color: var(--menu-border, rgba(255, 255, 255, 0.1));
          color: var(--input-text, #fff);
        "
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase opacity-70">
            {{
              activeCreator === "code"
                ? "Добавить сниппет кода"
                : activeCreator === "todo"
                  ? "Добавить чек-лист (каждый пункт с новой строки)"
                  : "Добавить ссылку"
            }}
          </span>
          <input
            v-if="activeCreator === 'code' || activeCreator === 'link'"
            v-model="creatorMeta"
            :placeholder="
              activeCreator === 'code' ? 'Язык (ts, py...)' : 'Название'
            "
            class="text-xs px-2 py-1 rounded bg-white/5 border border-white/10 focus:outline-none"
          />
        </div>

        <textarea
          v-model="creatorInput"
          rows="3"
          :placeholder="
            activeCreator === 'code'
              ? 'Вставьте код сюда...'
              : activeCreator === 'todo'
                ? 'Купить молоко\nСделать рефакторинг'
                : 'https://example.com'
          "
          class="w-full text-xs font-mono p-2 rounded-lg bg-black/20 focus:outline-none resize-none"
        ></textarea>

        <div class="flex justify-end gap-2">
          <button
            type="button"
            @click="activeCreator = null"
            class="text-xs px-3 py-1 rounded-lg hover:bg-white/10 transition-colors"
          >
            Отмена
          </button>
          <button
            type="button"
            @click="confirmCreator"
            class="text-xs px-3 py-1 rounded-lg bg-sky-500 text-white flex items-center gap-1 hover:brightness-110 transition-all shadow-md shadow-sky-500/20"
          >
            <Check class="w-3.5 h-3.5" /> Добавить
          </button>
        </div>
      </div>
    </Transition>

    <!-- 2. БЛОК НАД ИНПУТОМ: Трей выбранных файлов -->
    <Transition name="picker">
      <div
        v-if="attachments.length > 0"
        class="flex gap-2 mb-3 px-1 overflow-x-auto custom-scrollbar z-20 relative"
      >
        <div
          v-for="item in attachments"
          :key="item.id"
          class="flex items-center gap-3 pl-3 pr-2 py-2 rounded-full border backdrop-blur-md transition-all hover:bg-white/5 shrink-0 shadow-lg"
          style="
            background: var(--input-bg, rgba(15, 23, 42, 0.6));
            border-color: var(--menu-border, rgba(255, 255, 255, 0.1));
            color: var(--input-text, #fff);
          "
        >
          <div
            class="size-8 rounded-full flex items-center justify-center bg-white/5 shrink-0 overflow-hidden"
          >
            <img
              v-if="item.previewUrl"
              :src="item.previewUrl"
              class="w-full h-full object-cover"
            />
            <span
              v-else-if="item.kind === 'color'"
              class="w-full h-full rounded-full border border-white/20"
              :style="{ backgroundColor: item.color }"
            />
            <component
              v-else
              :is="getAttachmentIcon(item)"
              class="w-4 h-4 opacity-70"
            />
          </div>

          <div class="flex flex-col min-w-0 max-w-[160px]">
            <span class="text-sm font-medium truncate leading-tight">
              {{ item.title }}
            </span>
            <span class="text-xs opacity-50 uppercase leading-tight truncate">
              {{ item.subtitle }}
            </span>
          </div>

          <button
            type="button"
            @click="removeAttachment(item.id)"
            class="size-6 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors ml-1"
          >
            <XIcon class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </Transition>

    <!-- 3. ОСНОВНОЕ ПОЛЕ ВВОДА (Таблетка) -->
    <div class="ci-root relative group">
      <div
        class="ci-glass absolute inset-0 transition-all"
        :class="{
          'ring-2 ring-sky-400 shadow-[0_0_15px_rgba(56,189,248,0.3)]':
            isDraggingOver,
        }"
      ></div>

      <div
        class="ci-glow-wrap absolute inset-0 pointer-events-none overflow-hidden opacity-0 group-focus-within:opacity-100 transition-opacity duration-700 z-0"
      >
        <div class="ci-glow-spin absolute -inset-[150%]"></div>
      </div>

      <div class="relative z-10 flex items-end gap-2.5 px-3 py-3">
        <!-- Кнопка Плюс / Крестик -->
        <button
          ref="plusBtnRef"
          type="button"
          :title="isPlusActive ? 'Отменить выбор' : 'Меню вложений'"
          @mousedown.stop
          @click="handlePlusAction"
          class="mb-0.5 flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-full transition-all duration-300"
          :class="
            isPlusActive
              ? 'bg-sky-400 text-white shadow-[0_0_15px_rgba(56,189,248,0.5)] rotate-0'
              : 'bg-white/5 text-white/50 hover:bg-white/10 hover:text-white'
          "
        >
          <Transition name="icon-fade" mode="out-in">
            <XIcon v-if="isPlusActive" key="x" class="w-5 h-5" />
            <Plus
              v-else
              key="plus"
              class="w-5 h-5 transform transition-transform duration-300"
              :class="{ 'rotate-45': isMenuOpen && !isPlusActive }"
            />
          </Transition>
        </button>

        <input
          ref="fileInputRef"
          type="file"
          multiple
          class="hidden"
          :accept="acceptTypes"
          @change="onFilesSelected"
        />

        <!-- Поле ввода текста -->
        <div class="flex-1 relative min-w-0 py-1">
          <textarea
            ref="textareaRef"
            :value="modelValue"
            @input="onInput"
            @paste="onPaste"
            @keydown.enter.exact.prevent="handleSend"
            :placeholder="placeholder || 'Напишите сообщение...'"
            rows="1"
            class="ci-textarea w-full bg-transparent focus:outline-none leading-relaxed resize-none overflow-y-auto break-words whitespace-pre-wrap"
          ></textarea>
        </div>

        <!-- 🌟 Кнопка открытия продвинутого редактора заметок -->
        <button
          type="button"
          title="Развернуть в редактор заметок"
          class="mb-0.5 flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-full bg-white/5 text-white/50 hover:bg-white/10 hover:text-white transition-all duration-200"
          @click="openAdvancedEditor"
        >
          <Maximize2 class="w-4 h-4" />
        </button>

        <!-- Кнопка отправки -->
        <button
          type="button"
          @click="handleSend"
          :disabled="!canSend"
          class="ci-send flex-shrink-0 w-10 h-10 mb-0.5 flex items-center justify-center rounded-full transition-all duration-300"
          :class="
            canSend
              ? 'ci-send-active hover:scale-110 active:scale-95'
              : 'bg-white/5 text-white/30 cursor-not-allowed'
          "
        >
          <Send
            class="w-4 h-4 transform transition-transform duration-200"
            :class="{ 'translate-x-[1px] rotate-12': canSend }"
          />
        </button>
      </div>

      <Transition name="picker">
        <AttachmentPicker
          v-if="showBigPicker"
          :items="fullAttachmentItems"
          @close="showBigPicker = false"
          class="absolute bottom-full left-0 mb-3 z-30"
        />
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.ci-root,
.ci-glass,
.ci-glow-wrap {
  border-radius: var(--input-radius, 32px);
}

.ci-glass {
  background-color: var(--input-bg, rgba(15, 23, 42, 0.45));
  border: 1px solid var(--input-border, rgba(255, 255, 255, 0.1));
  backdrop-filter: blur(var(--input-blur, 24px));
  -webkit-backdrop-filter: blur(var(--input-blur, 24px));
  box-shadow:
    var(--input-shadow, 0 8px 32px rgba(0, 0, 0, 0.3)),
    inset 0 2px 4px rgba(255, 255, 255, 0.05),
    inset 0 -1px 2px rgba(0, 0, 0, 0.2);
}

.ci-glow-wrap {
  padding: var(--input-glow-width, 1.5px);
  -webkit-mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  mask-composite: exclude;
}

.ci-glow-spin {
  opacity: var(--input-glow-opacity, 1);
  background: conic-gradient(
    from 0deg,
    transparent 0%,
    var(--input-glow, #fff) 20%,
    transparent 40%,
    transparent 50%,
    var(--input-glow-2, #fff) 70%,
    transparent 90%,
    transparent 100%
  );
  animation: ci-spin var(--input-glow-speed, 4s) linear infinite;
}

@keyframes ci-spin {
  to {
    transform: rotate(360deg);
  }
}

.ci-textarea {
  color: var(--input-text, #fff);
  font-size: var(--input-font-size, 15px);
  max-height: var(--input-max-height, 150px);
  scrollbar-width: none;
}
.ci-textarea::-webkit-scrollbar {
  display: none;
}
.ci-textarea::placeholder {
  color: var(--input-placeholder, rgba(255, 255, 255, 0.4));
}

.ci-send-active {
  background: var(--input-send-bg, #38bdf8);
  color: var(--input-send-text, #fff);
  box-shadow: 0 0 15px var(--input-send-glow, #38bdf8);
}
.ci-send-active:hover {
  background: var(--input-send-bg-hover, #7dd3fc);
}

.icon-fade-enter-active,
.icon-fade-leave-active {
  transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.icon-fade-enter-from {
  opacity: 0;
  transform: scale(0.5) rotate(-90deg);
}
.icon-fade-leave-to {
  opacity: 0;
  transform: scale(0.5) rotate(90deg);
}

.picker-enter-active,
.picker-leave-active {
  transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.picker-enter-from,
.picker-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.95);
}

.custom-scrollbar::-webkit-scrollbar {
  height: 4px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.15);
  border-radius: 4px;
}
</style>
