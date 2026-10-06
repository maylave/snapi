<!-- src/components/Notification.vue -->
<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'

// Импортируем все наши новые компоненты иконок
import IconError from '@/components/notification/icons/IconError.vue'
import IconInfo from '@/components/notification/icons/IconInfo.vue'
import IconLoading from '@/components/notification/icons/IconLoading.vue'
import IconSuccess from '@/components/notification/icons/IconSuccess.vue'
import IconSync from '@/components/notification/icons/IconSync.vue'
import IconUpload from '@/components/notification/icons/IconUpload.vue'
import NotificationSliderbar from '@/components/notification/NotificationSliderbar.vue'

type NotificationType = 'info' | 'success' | 'error' | 'loading' | 'sync' | 'upload'

const props = withDefaults(defineProps<{
  type?: NotificationType
  title?: string
  message: string
  isVisible?: boolean
}>(), {
  type: 'info',
  isVisible: true
})

const emits = defineEmits<{ (e: 'close'): void }>()

// Состояние для раскрытия текста
const isExpanded = ref(false)

// Проверяем, нужно ли показывать прогресс-бар и проценты для текущего типа
const showProgress = computed(() => {
  return ['upload', 'sync', 'loading'].includes(props.type || '')
})

// Маппинг иконок
const currentIconComponent = computed(() => {
  const iconMap: Record<string, any> = {
    upload: IconUpload,
    success: IconSuccess,
    error: IconError,
    sync: IconSync,
    loading: IconLoading,
    info: IconInfo
  }
  return iconMap[props.type || 'info'] || IconInfo
})

const typeStyles = computed(() => {
  switch (props.type) {
    case 'success': return 'border-green-500/30 text-green-400'
    case 'error': return 'border-red-500/30 text-red-400'
    case 'sync':
    case 'loading':
    case 'upload': return 'border-[var(--color-accent)]/30 text-[var(--color-accent)]'
    default: return 'border-gray-500/30 text-gray-300'
  }
})


const currentProgress = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

const startLoopTimer = () => {
  timer = setInterval(() => {
    currentProgress.value += 1
    if (currentProgress.value >= 90) {
      setTimeout(() => {
        currentProgress.value = 0
      }, 400) 
    }
  }, 150)
}

onMounted(() => {
  startLoopTimer()
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <transition
    enter-active-class="transition ease-out duration-300"
    enter-from-class="transform translate-y-4 opacity-0"
    enter-to-class="transform translate-y-0 opacity-100"
    leave-active-class="transition ease-in duration-200"
    leave-from-class="transform translate-y-0 opacity-100"
    leave-to-class="transform translate-y-4 opacity-0"
  >
    <div v-if="isVisible" class="fixed bottom-6 right-6 z-40">
      <!-- Изменили items-center на items-start, чтобы иконки оставались вверху при раскрытии -->
      <div 
        class="flex items-start gap-3 w-80 min-h-[50px] p-3 rounded-xl bg-[#051424]/80 backdrop-blur-lg border shadow-lg shadow-black/20"
        :class="typeStyles"
      >
        
        <!-- КОНТЕЙНЕР ДЛЯ ИКОНКИ -->
        <div class="flex-shrink-0 flex items-center justify-center min-w-[24px] mt-0.5 icon-container">
          <component 
            :is="currentIconComponent" 
            class="w-auto"
            :class="type === 'upload' ? 'h-10' : 'h-5 w-5'" 
          />
        </div>

        <!-- ТЕКСТОВАЯ ЧАСТЬ -->
        <div class="flex-1 flex flex-col justify-center gap-1.5 w-full">
          
          <!-- Заголовок, Процент и Кнопка разворота -->
          <div class="flex items-center justify-between w-full">
            <p v-if="title" class="text-sm font-semibold text-white/90 truncate pr-2">{{ title }}</p>
            
            <div class="flex items-center gap-2 flex-shrink-0">
              <!-- Проценты (визуально наследуют цвет от typeStyles) -->
              <span v-if="showProgress" class="text-xs font-mono font-bold">
                {{ currentProgress }}%
              </span>
              
              <!-- Кнопка Развернуть -->
              <button 
                v-if="message" 
                @click="isExpanded = !isExpanded" 
                class="p-0.5 rounded text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                title="Развернуть/Свернуть"
              >
                <!-- Иконка стрелочки с плавной ротацией -->
                <svg 
                  class="w-4 h-4 transform transition-transform duration-300 ease-in-out" 
                  :class="{ 'rotate-180': isExpanded }" 
                  fill="none" viewBox="0 0 24 24" stroke="currentColor"
                >
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            </div>
          </div>

          <!-- Прогресс-бар -->
          <NotificationSliderbar v-if="showProgress" :progress="currentProgress" />

          <!-- Скрытое сообщение (Плавное раскрытие через CSS Grid) -->
          <div 
            class="grid transition-all duration-300 ease-in-out"
            :class="isExpanded ? 'grid-rows-[1fr] opacity-100 mt-1' : 'grid-rows-[0fr] opacity-0'"
          >
            <div class="overflow-hidden">
              <p class="text-xs text-white/70 leading-relaxed pb-1">
                {{ message }}
              </p>
            </div>
          </div>
        </div>

        <!-- КРЕСТИК ЗАКРЫТИЯ -->
        <button @click="emits('close')" class="flex-shrink-0 mt-0.5 text-white/40 hover:text-white transition-colors cursor-pointer">
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

      </div>
    </div>
  </transition>
</template>

<style scoped>
.icon-container:hover :deep(.mouth) { transform: scale(1.4) translateY(-3px); stroke: #ff5e8c; }
.icon-container:hover :deep(.blush) { opacity: 0.6; }
.icon-container:hover :deep(.arrow) { animation-duration: 1.5s; }
.icon-container:hover :deep(.face) { animation: none; transform: translateY(-2px); }
</style>