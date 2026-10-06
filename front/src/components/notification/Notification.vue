<!-- src/components/notification/Notification.vue -->
<script lang="ts" setup>
import IconError from '@/components/notification/icons/IconError.vue'
import IconInfo from '@/components/notification/icons/IconInfo.vue'
import IconLoading from '@/components/notification/icons/IconLoading.vue'
import IconSuccess from '@/components/notification/icons/IconSuccess.vue'
import IconSync from '@/components/notification/icons/IconSync.vue'
import IconUpload from '@/components/notification/icons/IconUpload.vue'
import NotificationSliderbar from '@/components/notification/NotificationSliderbar.vue'
import type { NotificationType } from '@/composables/useNotifications'
import { computed, ref } from 'vue'

const props = defineProps<{
  type: NotificationType
  title?: string
  message: string
}>()

const emits = defineEmits<{ (e: 'close'): void }>()
const isExpanded = ref(false)

const showProgress = computed(() => ['upload', 'sync', 'loading'].includes(props.type))

const currentIconComponent = computed(() => {
  const iconMap: Record<string, any> = {
    upload: IconUpload, success: IconSuccess, error: IconError,
    sync: IconSync, loading: IconLoading, info: IconInfo
  }
  return iconMap[props.type] || IconInfo
})

const typeStyles = computed(() => {
  switch (props.type) {
    case 'success': return 'border-green-500/30 text-green-400'
    case 'error': return 'border-red-500/30 text-red-400'
    case 'sync': case 'loading': case 'upload': return 'border-[var(--color-accent)]/30 text-[var(--color-accent)]'
    default: return 'border-gray-500/30 text-gray-300'
  }
})
</script>

<template>
  <div 
    class="flex items-start gap-3 w-80 p-3 rounded-xl bg-[#051424]/90 backdrop-blur-xl border shadow-2xl shadow-black/40"
    :class="typeStyles"
  >
    <div class="flex-shrink-0 flex items-center justify-center min-w-[24px] mt-0.5 icon-container">
      <component :is="currentIconComponent" class="w-auto" :class="type === 'upload' ? 'h-10' : 'h-5 w-5'" />
    </div>

    <div class="flex-1 flex flex-col justify-center gap-1.5 w-full">
      <div class="flex items-center justify-between w-full">
        <p v-if="title" class="text-sm font-semibold text-white/90 truncate pr-2">{{ title }}</p>
        <div class="flex items-center gap-2 flex-shrink-0">
          <button v-if="message" @click="isExpanded = !isExpanded" class="p-0.5 rounded text-white/50 hover:text-white hover:bg-white/10 transition-colors">
            <svg class="w-4 h-4 transform transition-transform duration-300 ease-in-out" :class="{ 'rotate-180': isExpanded }" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Включаем пульсацию для событий синхронизации -->
      <NotificationSliderbar v-if="showProgress" :indeterminate="true" />

      <div class="grid transition-all duration-300 ease-in-out" :class="isExpanded ? 'grid-rows-[1fr] opacity-100 mt-1' : 'grid-rows-[0fr] opacity-0'">
        <div class="overflow-hidden">
          <p class="text-xs text-white/70 leading-relaxed pb-1">{{ message }}</p>
        </div>
      </div>
    </div>

    <button @click="emits('close')" class="flex-shrink-0 mt-0.5 text-white/40 hover:text-white transition-colors">
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
      </svg>
    </button>
  </div>
</template>