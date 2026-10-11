<!-- src/components/ChatInputPanel.vue -->
<script setup lang="ts">
import { ref, watch, nextTick } from "vue";
import AttachmentMenu from "./AttachmentMenu.vue";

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
const isFocused = ref(false);

// Автоматическое изменение высоты
const autoResize = () => {
  const textarea = textareaRef.value;
  if (!textarea) return;
  textarea.style.height = "auto";
  textarea.style.height = `${Math.min(textarea.scrollHeight, 150)}px`;
};

// Обработка ввода
const onInput = (event: Event) => {
  const target = event.target as HTMLTextAreaElement;
  emit("update:modelValue", target.value);
  autoResize();
};

// Отправка сообщения
const handleSend = () => {
  if (props.modelValue.trim()) {
    emit("send");
  }
};

// Проброс файлов из компонента меню
const handleFiles = (files: FileList) => {
  emit("upload-files", files);
};

// Сброс высоты при очистке инпута извне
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
    <!-- 
      ГЛАВНЫЙ КОНТЕЙНЕР
      Привязываем CSS-переменные для интеграции с вашими JSON-модами 
    -->
    <div
      class="relative group rounded-[2rem]"
      style="
        --local-bg: var(--input-bg, rgba(15, 23, 42, 0.45));
        --local-glow: var(--input-glow, #ffffff);
        --local-blur: var(--input-blur, 24px);
      "
    >
      <!-- 
        1. СЛОЙ ЖИДКОГО СТЕКЛА
        Перекрывает вращающийся фон, сохраняя заданный цвет и размытие.
      -->
      <div
        class="absolute inset-0 rounded-[2rem] transition-all duration-300 shadow-[0_8px_32px_rgba(0,0,0,0.3)] group-focus-within:shadow-[0_8px_32px_rgba(0,0,0,0.5)] border border-white/10"
        style="
          background-color: var(--local-bg);
          backdrop-filter: blur(var(--local-blur));
          -webkit-backdrop-filter: blur(var(--local-blur));
          box-shadow:
            inset 0 2px 4px rgba(255, 255, 255, 0.05),
            inset 0 -1px 2px rgba(0, 0, 0, 0.2);
        "
      ></div>

      <!-- 
        2. ВРАЩАЮЩАЯСЯ РАМКА С МАСКОЙ
        Видна только по краям (1.5px), центр вырезан маской.
        Появляется только при фокусе (group-focus-within:opacity-100).
      -->
      <div
        class="absolute inset-0 rounded-[2rem] pointer-events-none p-[1.5px] overflow-hidden opacity-0 group-focus-within:opacity-100 transition-opacity duration-700 z-0"
        style="
          -webkit-mask:
            linear-gradient(#fff 0 0) content-box,
            linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask:
            linear-gradient(#fff 0 0) content-box,
            linear-gradient(#fff 0 0);
          mask-composite: exclude;
        "
      >
        <div
          class="absolute -inset-[150%] animate-[spin_4s_linear_infinite]"
          style="
            background: conic-gradient(
              from 0deg,
              transparent 0%,
              var(--local-glow) 20%,
              transparent 40%,
              transparent 50%,
              var(--local-glow) 70%,
              transparent 90%,
              transparent 100%
            );
          "
        ></div>
      </div>

      <!-- 
        3. КОНТЕНТ (Инпут, Кнопки)
      -->
      <div class="relative z-10 flex items-end gap-3 px-3 py-3">
        <!-- Кнопка вложений (+) с выпадающим меню -->
        <AttachmentMenu @upload-files="handleFiles" class="mb-0.5" />

        <!-- Поле ввода текста -->
        <div class="flex-1 relative min-w-0 py-1">
          <textarea
            ref="textareaRef"
            :value="modelValue"
            @input="onInput"
            @keydown.enter.exact.prevent="handleSend"
            @focus="isFocused = true"
            @blur="isFocused = false"
            :placeholder="placeholder || 'Напишите сообщение...'"
            rows="1"
            class="w-full bg-transparent text-slate-100 placeholder:text-slate-400 focus:outline-none text-[15px] leading-relaxed resize-none overflow-y-auto max-h-[150px] break-words whitespace-pre-wrap scrollbar-none"
          ></textarea>
        </div>

        <!-- Кнопка отправки -->
        <button
          @click="handleSend"
          :disabled="!modelValue.trim()"
          class="flex-shrink-0 w-10 h-10 mb-0.5 flex items-center justify-center rounded-full transition-all duration-300"
          :class="[
            modelValue.trim()
              ? 'bg-sky-500 text-white hover:bg-sky-400 hover:scale-110 active:scale-95 shadow-[0_0_15px_rgba(14,165,233,0.4)]'
              : 'bg-white/5 text-slate-500 cursor-not-allowed',
          ]"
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
/* Скрываем стандартный скроллбар */
.scrollbar-none::-webkit-scrollbar {
  display: none;
}
.scrollbar-none {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
