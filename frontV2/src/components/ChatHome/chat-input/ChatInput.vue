<!-- src/components/ChatInputPanel.vue -->
<script setup lang="ts">
import { ref, watch, nextTick } from "vue";
import { storeToRefs } from "pinia";
import { useContextMenuStore } from "@/stores/contexMenu";
import { getAttachmentMenuItems } from "@/config/contextMenu/attachment";
import AttachmentTray from "./AttachmentTray.vue";

const props = defineProps<{
  modelValue: string;
  placeholder?: string;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
  send: [];
  "upload-files": [files: FileList];
}>();

const textareaRef = ref<HTMLTextAreaElement>();

// --- Вложения ---
const contextMenuStore = useContextMenuStore();
const { isOpen: isMenuOpen } = storeToRefs(contextMenuStore);

const plusBtnRef = ref<HTMLButtonElement>();
const fileInputRef = ref<HTMLInputElement>();
const acceptTypes = ref("");

const pickFiles = (accept: string) => {
  acceptTypes.value = accept;
  nextTick(() => fileInputRef.value?.click());
};

const toggleAttachmentMenu = () => {
  if (!plusBtnRef.value) return;
  contextMenuStore.toggleAt(
    plusBtnRef.value,
    getAttachmentMenuItems({
      onPickImage: () => pickFiles("image/*,video/*"),
      onPickFile: () => pickFiles("*/*"),
    }),
    "top",
  );
};

const onFilesSelected = (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (input.files?.length) emit("upload-files", input.files);
  input.value = "";
};

// Автоматическая высота. Максимум берётся из --input-max-height
const autoResize = () => {
  const textarea = textareaRef.value;
  if (!textarea) return;
  const max = parseFloat(getComputedStyle(textarea).maxHeight) || 150;
  textarea.style.height = "auto";
  textarea.style.height = `${Math.min(textarea.scrollHeight, max)}px`;
};

const onInput = (event: Event) => {
  const target = event.target as HTMLTextAreaElement;
  emit("update:modelValue", target.value);
  autoResize();
};

const handleSend = () => {
  if (props.modelValue.trim()) emit("send");
};

watch(
  () => props.modelValue,
  async (newValue) => {
    if (!newValue) {
      await nextTick();
      autoResize();
    }
  },
);
</script>

<template>
  <div class="w-full max-w-4xl mx-auto px-4 pb-6">
    <div class="ci-root relative group">
      <!-- Панель вложений: внутри .ci-root, чтобы bottom-full считался от поля ввода -->
      <AttachmentTray />

      <!-- 1. Стекло -->
      <div class="ci-glass absolute inset-0"></div>

      <!-- 2. Вращающаяся рамка (видна при фокусе) -->
      <div
        class="ci-glow-wrap absolute inset-0 pointer-events-none overflow-hidden opacity-0 group-focus-within:opacity-100 transition-opacity duration-700 z-0"
      >
        <div class="ci-glow-spin absolute -inset-[150%]"></div>
      </div>

      <!-- 3. Контент -->
      <div class="relative z-10 flex items-end gap-3 px-3 py-3">
        <button
          ref="plusBtnRef"
          type="button"
          title="Меню"
          @mousedown.stop
          @click="toggleAttachmentMenu"
          class="mb-0.5 flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-full transition-all duration-300"
          :class="
            isMenuOpen
              ? 'bg-accent text-white shadow-[0_0_15px_var(--color-accent)]'
              : 'bg-surface-bright/50 text-on-surface-variant hover:bg-surface-bright hover:text-on-surface'
          "
        >
          <svg
            class="w-5 h-5 transform transition-transform duration-300"
            :class="{ 'rotate-45': isMenuOpen }"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M12 4v16m8-8H4"
            />
          </svg>
        </button>

        <input
          ref="fileInputRef"
          type="file"
          multiple
          class="hidden"
          :accept="acceptTypes"
          @change="onFilesSelected"
        />

        <div class="flex-1 relative min-w-0 py-1">
          <textarea
            ref="textareaRef"
            :value="modelValue"
            @input="onInput"
            @keydown.enter.exact.prevent="handleSend"
            :placeholder="placeholder || 'Напишите сообщение...'"
            rows="1"
            class="ci-textarea w-full bg-transparent focus:outline-none leading-relaxed resize-none overflow-y-auto break-words whitespace-pre-wrap"
          ></textarea>
        </div>

        <button
          @click="handleSend"
          :disabled="!modelValue.trim()"
          class="ci-send flex-shrink-0 w-10 h-10 mb-0.5 flex items-center justify-center rounded-full transition-all duration-300"
          :class="
            modelValue.trim()
              ? 'ci-send-active hover:scale-110 active:scale-95'
              : 'bg-white/5 text-on-surface-variant/50 cursor-not-allowed'
          "
        >
          <svg
            class="w-4 h-4 transform transition-transform duration-200"
            :class="{ 'translate-x-[1px] rotate-12': modelValue.trim() }"
            fill="currentColor"
            viewBox="0 0 24 24"
          >
            <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ci-root,
.ci-glass,
.ci-glow-wrap {
  border-radius: var(--input-radius);
}

.ci-glass {
  background-color: var(--input-bg);
  border: 1px solid var(--input-border);
  backdrop-filter: blur(var(--input-blur));
  -webkit-backdrop-filter: blur(var(--input-blur));
  box-shadow:
    var(--input-shadow),
    inset 0 2px 4px rgba(255, 255, 255, 0.05),
    inset 0 -1px 2px rgba(0, 0, 0, 0.2);
}

/* Рамка: вырезаем центр маской, остаётся только кольцо толщиной --input-glow-width */
.ci-glow-wrap {
  padding: var(--input-glow-width);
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
  opacity: var(--input-glow-opacity);
  background: conic-gradient(
    from 0deg,
    transparent 0%,
    var(--input-glow) 20%,
    transparent 40%,
    transparent 50%,
    var(--input-glow-2) 70%,
    transparent 90%,
    transparent 100%
  );
  animation: ci-spin var(--input-glow-speed) linear infinite;
}

@keyframes ci-spin {
  to {
    transform: rotate(360deg);
  }
}

.ci-textarea {
  color: var(--input-text);
  font-size: var(--input-font-size);
  max-height: var(--input-max-height);
  scrollbar-width: none;
}
.ci-textarea::-webkit-scrollbar {
  display: none;
}
.ci-textarea::placeholder {
  color: var(--input-placeholder);
}

.ci-send-active {
  background: var(--input-send-bg);
  color: var(--input-send-text);
  box-shadow: 0 0 15px var(--input-send-glow);
}
.ci-send-active:hover {
  background: var(--input-send-bg-hover);
}
</style>