<script setup lang="ts">
import CodePreview from '@/components/chat/CodePreview.vue'
import CodePreviewModal from '@/components/chat/modal/CodePreviewModal.vue'
import MessageColorSwatches from '@/components/chat/MessageColorSwatches.vue'
import type { Component } from 'vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{
  fileName: string
  fileSize?: string
  fileUrl?: string
  icon: Component
  textContent?: string
  fileColors?: string[]
  language?: string
}>()

const isExpanded = ref(false)
const isFullscreen = ref(false)
const isActionsOpen = ref(false)
const actionsRoot = ref<HTMLElement | null>(null)

const handleClickOutside = (event: MouseEvent) => {
  if (actionsRoot.value && !actionsRoot.value.contains(event.target as Node)) {
    isActionsOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleClickOutside)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleClickOutside)
})

const extensionToLanguage: Record<string, string> = {
  ts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  jsx: 'jsx',
  vue: 'vue',
  py: 'python',
  json: 'json',
  html: 'html',
  css: 'css',
  scss: 'scss',
  md: 'markdown',
  yml: 'yaml',
  yaml: 'yaml',
  sh: 'bash',
  bash: 'bash',
  sql: 'sql',
  php: 'php',
  go: 'go',
  rs: 'rust',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
  cs: 'csharp',
  lua: 'lua',
  xml: 'xml',
  txt: 'plaintext',
}

const getLanguageFromFileName = (fileName: string): string => {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  return extensionToLanguage[ext] ?? 'plaintext'
}

const resolvedLanguage = computed(() => {
  return props.language ?? getLanguageFromFileName(props.fileName)
})

const copyToClipboard = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text)
  } catch (e) {
    console.error(e)
  }
}

const previewLines = computed(() => {
  if (!props.textContent) return []
  const lines = props.textContent.split('\n')
  return isExpanded.value ? lines : lines.slice(0, 5)
})

const hasMoreContent = computed(() => {
  if (!props.textContent) return false
  return props.textContent.split('\n').length > 5
})

const runAction = (action: () => void) => {
  action()
  isActionsOpen.value = false
}
</script>

<template>
  <div class="w-full relative overflow-hidden rounded-2xl rounded-bl-none">
    <!-- Верхняя панель: имя файла + действия -->
    <div
      class="relative h-8 flex items-center justify-between px-4"
      :class="textContent ? 'pr-1' : 'pr-2'"
    >
      <div class="absolute inset-0 bg-frame-800/5 rounded-t-2xl pointer-events-none w-full"></div>

      <!-- Информация о файле -->
      <div class="flex items-center gap-3 relative z-10">
        <div class="p-2.5 w-8 h-8 flex items-center justify-center text-white">
          <component :is="icon" class="w-5 h-5" />
        </div>
        <div>
          <p class="text-sm font-semibold text-white">{{ fileName }}</p>
        </div>
      </div>

      <!-- Если контента нет — сразу кнопка "скачать", без "..." -->
      <a
        v-if="!textContent && fileUrl"
        :href="fileUrl"
        :download="fileName"
        @click.stop
        class="flex items-center justify-center w-9 h-9 rounded-lg hover:bg-white/5 active:scale-90 transition-all duration-200 ease-apple text-slate-400 hover:text-white relative z-10 shrink-0"
        title="Скачать файл"
      >
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
          />
        </svg>
      </a>

      <!-- Если есть контент — сворачиваемая панель действий за "..." -->
      <div v-else ref="actionsRoot" class="flex items-center gap-1 relative z-10">
        <div
          class="flex items-center gap-1 overflow-hidden transition-all duration-500 ease-apple"
          :class="
            isActionsOpen
              ? 'max-w-[200px] opacity-100 scale-100'
              : 'max-w-0 opacity-0 scale-90 pointer-events-none'
          "
          style="transform-origin: right center"
        >
          <button
            v-if="hasMoreContent"
            @click="isExpanded = !isExpanded"
            class="flex items-center justify-center w-9 h-9 rounded-lg hover:bg-white/5 active:scale-90 transition-all duration-200 ease-apple text-slate-400 hover:text-white shrink-0"
            :title="isExpanded ? 'Свернуть' : 'Развернуть'"
          >
            <svg
              class="w-4 h-4 transition-transform duration-300 ease-apple"
              :class="{ 'rotate-180': isExpanded }"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>

          <button
            v-if="textContent"
            @click.stop="runAction(() => (isFullscreen = true))"
            class="flex items-center justify-center w-9 h-9 rounded-lg hover:bg-white/5 active:scale-90 transition-all duration-200 ease-apple text-slate-400 hover:text-white shrink-0"
            title="На весь экран"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
              />
            </svg>
          </button>

          <button
            v-if="textContent"
            @click.stop="runAction(() => copyToClipboard(textContent!))"
            class="flex items-center justify-center w-9 h-9 rounded-lg hover:bg-white/5 active:scale-90 transition-all duration-200 ease-apple text-slate-400 hover:text-white shrink-0"
            title="Копировать"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
              />
            </svg>
          </button>

          <a
            v-if="fileUrl"
            :href="fileUrl"
            :download="fileName"
            @click.stop="isActionsOpen = false"
            class="flex items-center justify-center w-9 h-9 rounded-lg hover:bg-white/5 active:scale-90 transition-all duration-200 ease-apple text-slate-400 hover:text-white shrink-0"
            title="Скачать файл"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              />
            </svg>
          </a>
        </div>

        <button
          @click.stop="isActionsOpen = !isActionsOpen"
          class="flex items-center justify-center w-9 h-9 rounded-lg hover:bg-white/5 active:scale-90 transition-all duration-200 ease-apple text-slate-400 hover:text-white shrink-0"
          :class="{ 'bg-white/5 text-white': isActionsOpen }"
          title="Действия"
        >
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M12 5v.01M12 12v.01M12 19v.01"
            />
          </svg>
        </button>
      </div>
    </div>

    <!-- Разделитель между шапкой и содержимым -->
    <div
      v-if="textContent || (fileColors && fileColors.length > 0)"
      class="h-px bg-white/5 w-full"
    ></div>

    <!-- Содержимое: текст и цвета -->
    <div v-if="textContent" class="p-4 pb-2 relative z-10">
      <CodePreview :code="previewLines.join('\n')" :language="resolvedLanguage" />
    </div>

    <div v-if="fileColors && fileColors.length > 0" class="px-4 pb-4 relative z-10 bg-frame-800/20">
      <MessageColorSwatches :colors="fileColors" @copy="copyToClipboard" />
    </div>

    <CodePreviewModal
      v-if="textContent"
      v-model="isFullscreen"
      :file-name="fileName"
      :file-size="fileSize"
      :text-content="textContent"
      :icon="icon"
    />
  </div>
</template>

<style scoped>
.ease-apple {
  transition-timing-function: cubic-bezier(0.32, 0.72, 0, 1);
}

.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.2);
  border-radius: 10px;
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background: rgba(148, 163, 184, 0.4);
}
</style>
