<script lang="ts" setup>
import type { Attachment } from '@/types/attachment'
import { formatSize, extensionOf, formatDuration } from '@/types/attachment'

defineProps<{
  attachments: Attachment[]
}>()

const emit = defineEmits<{
  remove: [id: string]
  'copy-color': [color: string]
}>()

function handleCopyColor(color: string) {
  navigator.clipboard.writeText(color)
  emit('copy-color', color)
}
</script>

<template>
  <div
    v-if="attachments.length"
    class="relative overflow-hidden border rounded-4xl border-white/5 liquid-glass w-fit max-w-full shadow-xl"
  >
    <!-- Верхний блик -->
    <div
      class="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
    ></div>

    <TransitionGroup
      tag="div"
      name="attachment"
      class="flex gap-2 overflow-x-auto px-2 py-1.5 custom-scrollbar"
    >
      <!-- Элемент списка -->
      <div
        v-for="a in attachments"
        :key="a.id"
        class="group relative flex-shrink-0 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 hover:bg-white/[0.08] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
        :class="a.kind === 'color' ? 'p-1' : 'pl-1 pr-2 py-1'"
      >
        <!-- FILE -->
        <template v-if="a.kind === 'file'">
          <div
            v-if="a.previewUrl"
            class="w-9 h-9 rounded-lg overflow-hidden border border-white/10 flex-shrink-0 shadow-sm"
          >
            <img :src="a.previewUrl" :alt="a.file.name" class="w-full h-full object-cover" />
          </div>
          <div
            v-else
            class="w-9 h-9 rounded-lg border border-white/10 bg-slate-800/60 flex items-center justify-center flex-shrink-0"
          >
            <svg
              class="w-4 h-4 text-slate-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="1.5"
                d="M9 13h6m-6 4h6m2 4H7a2 2 0 01-2-2V5a2 2 0 012-2h6.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>

          <div class="flex flex-col leading-tight min-w-0">
            <span class="text-[11px] text-slate-200 truncate max-w-[8rem]" :title="a.file.name">
              {{ a.file.name }}
            </span>
            <span class="text-[9px] text-slate-500 whitespace-nowrap font-medium">
              {{
                a.previewUrl
                  ? formatSize(a.file.size)
                  : `${extensionOf(a.file.name).toUpperCase()} · ${formatSize(a.file.size)}`
              }}
            </span>
          </div>
        </template>

        <!-- AUDIO -->
        <template v-else-if="a.kind === 'audio'">
          <div
            class="w-9 h-9 rounded-lg border border-white/10 bg-sky-500/10 flex items-center justify-center flex-shrink-0 group-hover:bg-sky-500/20 transition-colors"
          >
            <svg class="w-4 h-4 text-sky-400" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>

          <div class="flex flex-col leading-tight min-w-0">
            <span class="text-[11px] text-slate-200 truncate max-w-[8rem]" :title="a.file.name">
              {{ a.file.name }}
            </span>
            <span class="text-[9px] text-slate-500 whitespace-nowrap font-medium">
              {{ formatDuration(a.duration) }} · {{ formatSize(a.file.size) }}
            </span>
          </div>
        </template>

        <!-- COLOR -->
        <template v-else-if="a.kind === 'color'">
          <button
            @click="handleCopyColor(a.value)"
            class="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-white/5 transition-colors w-full text-left"
            :title="`Копировать ${a.value}`"
          >
            <span
              class="w-7 h-7 rounded-md border border-white/20 flex-shrink-0 shadow-inner"
              :style="{ backgroundColor: a.value }"
            ></span>
            <span class="text-[10px] font-mono text-slate-300 whitespace-nowrap uppercase">
              {{ a.label ?? a.value }}
            </span>
          </button>
        </template>

        <!-- Кнопка удаления -->
        <button
          @click="emit('remove', a.id)"
          class="flex-shrink-0 w-5 h-5 flex items-center justify-center rounded-full text-slate-500 hover:text-red-400 hover:bg-red-400/10 transition-all opacity-0 group-hover:opacity-100 ml-1"
          title="Убрать"
        >
          <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2.5"
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
/* Анимации TransitionGroup */
.attachment-enter-active,
.attachment-leave-active {
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}
.attachment-enter-from,
.attachment-leave-to {
  opacity: 0;
  transform: scale(0.9) translateY(5px);
}
.attachment-move {
  transition: transform 0.25s ease;
}
</style>
