<script lang="ts" setup>
import CodePreviewModal from '@/components/chat/modal/CodePreviewModal.vue'
import ImagePreviewModal from '@/components/chat/modal/ImagePreviewModal.vue'
import { computed, ref, watch } from 'vue'
import MediaFilterTabs from './FilterMedia.vue'

const props = defineProps<{
  chatId: string
}>()

const activeFilter = ref('Все')
const mediaItems = ref<any[]>([])
const isLoading = ref(true)

// --- Состояние модальных окон ---
const isImagePreviewOpen = ref(false)
const currentPreviewIndex = ref(0)

const isFilePreviewOpen = ref(false)
const currentFile = ref<any>(null)

// --- Загрузка данных ---
const loadMedia = async () => {
  if (!props.chatId) {
    mediaItems.value = []
    isLoading.value = false
    return
  }

  isLoading.value = true
  if (typeof window !== 'undefined' && window.api && window.api.messages.getMedia) {
    try {
      const result = await window.api.messages.getMedia(props.chatId)
      if (result.success && result.data) {
        mediaItems.value = result.data
      }
    } catch (error) {
      console.error('Ошибка вызова IPC getMedia:', error)
    }
  }
  isLoading.value = false
}

watch(() => props.chatId, loadMedia, { immediate: true })

// --- Пагинация и фильтры ---
const PAGE_SIZE = 12
const currentPage = ref(0)

type AnimDirection = 'vertical' | 'slide-left' | 'slide-right'
const animName = ref<AnimDirection>('vertical')

const isIndicatorHovered = ref(false)
const showArrowsTemp = ref(false)
let arrowsTimeout: ReturnType<typeof setTimeout> | null = null

const filteredMedia = computed(() => {
  if (activeFilter.value === 'Все') return mediaItems.value
  const map: Record<string, string> = { 'Фото': 'photo', 'Видео': 'video', 'Файлы': 'file', 'Код': 'code'  }
  return mediaItems.value.filter(item => item.type === map[activeFilter.value])
})

const pagedMedia = computed(() => {
  const start = currentPage.value * PAGE_SIZE
  return filteredMedia.value.slice(start, start + PAGE_SIZE)
})

const photoItems = computed(() => {
  return filteredMedia.value
    .filter(item => item.type === 'photo')
    .map(item => ({ 
      url: item.src, 
      name: item.label, 
      meta: item.size 
    }))
})

// Обработчик клика по элементу сетки
const handleItemClick = (item: any) => {
  if (item.type === 'photo') {
    const index = photoItems.value.findIndex(p => p.url === item.src)
    currentPreviewIndex.value = index !== -1 ? index : 0
    isImagePreviewOpen.value = true
  } else {
    // Открываем модалку CodePreviewModal для кода, файлов и видео
    currentFile.value = item
    isFilePreviewOpen.value = true
  }
}

// --- Логика страниц ---
const totalPages = computed(() => Math.ceil(filteredMedia.value.length / PAGE_SIZE))
const hasNextPage = computed(() => currentPage.value < totalPages.value - 1)
const hasPrevPage = computed(() => currentPage.value > 0)
const arrowsVisible = computed(() => isIndicatorHovered.value || showArrowsTemp.value)

const flashArrows = () => {
  showArrowsTemp.value = true
  if (arrowsTimeout) clearTimeout(arrowsTimeout)
  arrowsTimeout = setTimeout(() => { showArrowsTemp.value = false }, 1200)
}

const nextPage = () => {
  if (!hasNextPage.value) return
  animName.value = 'slide-left'
  currentPage.value++
  flashArrows()
}

const prevPage = () => {
  if (!hasPrevPage.value) return
  animName.value = 'slide-right'
  currentPage.value--
  flashArrows()
}

const goToPage = (page: number) => {
  if (page === currentPage.value) return
  animName.value = page > currentPage.value ? 'slide-left' : 'slide-right'
  currentPage.value = page
}

const onFilterChange = (val: string) => {
  animName.value = 'vertical'
  activeFilter.value = val
  currentPage.value = 0
}

const onWheel = (e: WheelEvent) => {
  if (e.deltaY > 0) nextPage()
  else if (e.deltaY < 0) prevPage()
}
</script>

<template>
  <div>
    <MediaFilterTabs :tab="activeFilter" @update:tab="onFilterChange" />

    <div class="relative min-h-[200px]" @wheel.prevent="onWheel">
      <!-- Индикатор загрузки -->
      <div v-if="isLoading" class="absolute inset-0 flex items-center justify-center text-xs text-white/40">
        Загрузка...
      </div>
      
      <!-- Пустой список -->
      <div v-else-if="filteredMedia.length === 0" class="absolute inset-0 flex items-center justify-center text-xs text-white/40">
        Нет файлов
      </div>

      <!-- Сетка медиафайлов -->
      <Transition v-else :name="animName" mode="out-in">
        <div :key="`${activeFilter}-${currentPage}`" class="grid grid-cols-3 gap-1.5 pr-5">
          <div
            v-for="(item, index) in pagedMedia"
            :key="index"
            @click="handleItemClick(item)"
            class="aspect-square rounded-xl overflow-hidden relative group cursor-pointer bg-white/[0.03] border border-white/[0.06] hover:border-sky-400/50 transition-colors"
          >
            <!-- Фото -->
            <img 
              v-if="item.type === 'photo'" 
              :src="item.src" 
              :alt="item.label" 
              class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110" 
            />
            
            <!-- Видео -->
            <div 
              v-else-if="item.type === 'video'" 
              class="w-full h-full flex items-center justify-center bg-gradient-to-br from-white/[0.04] to-white/[0.01]"
            >
              <div class="w-9 h-9 rounded-full bg-white/15 backdrop-blur-sm flex items-center justify-center group-hover:bg-white/25 transition-colors duration-200">
                <svg class="w-4 h-4 text-white/80 ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
              </div>
              <span class="absolute bottom-1.5 right-1.5 text-[8px] text-white/60 bg-black/50 px-1 py-0.5 rounded-md backdrop-blur-sm">
                {{ item.duration || 'Медиа' }}
              </span>
            </div>

            <!-- Код -->
            <div 
              v-else-if="item.type === 'code'" 
              class="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-800/50 to-slate-900/50"
            >
              <svg class="w-7 h-7 text-sky-400/50 group-hover:text-sky-400/90 transition-colors duration-200" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5" />
              </svg>
              <span v-if="item.size" class="text-[8px] text-white/30 bg-black/20 px-1.5 py-0.5 rounded-full">
                {{ item.size }}
              </span>
            </div>
            
            <!-- Документы и Файлы -->
            <div 
              v-else 
              class="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-white/[0.03] to-white/[0.01]"
            >
              <svg class="w-7 h-7 text-white/20 group-hover:text-white/35 transition-colors duration-200" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span v-if="item.size" class="text-[8px] text-white/30 bg-black/20 px-1.5 py-0.5 rounded-full">
                {{ item.size }}
              </span>
            </div>
            
            <!-- Затемнение при наведении с названием файла -->
            <div class="absolute inset-0 bg-black/0 group-hover:bg-black/60 transition-colors duration-200 flex flex-col justify-end p-1.5 opacity-0 group-hover:opacity-100">
              <span class="text-[9px] text-white truncate font-medium drop-shadow-md leading-tight">
                {{ item.label }}
              </span>
            </div>
          </div>
        </div>
      </Transition>

  
      <div
        v-if="totalPages > 1 && !isLoading"
        class="absolute right-0 top-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5"
        @mouseenter="isIndicatorHovered = true"
        @mouseleave="isIndicatorHovered = false"
      >
        <button @click="prevPage" :disabled="!hasPrevPage"
          class="p-0.5 rounded-md transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          :class="[arrowsVisible && hasPrevPage ? 'opacity-100 translate-y-0 text-white/40 hover:text-white hover:bg-white/[0.08] active:scale-90' : 'opacity-0 -translate-y-1 pointer-events-none text-white/10']">
          <svg class="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7" /></svg>
        </button>
        
        <button v-for="page in totalPages" :key="page" @click="goToPage(page - 1)"
          class="rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          :class="page - 1 === currentPage ? 'w-1 h-4 bg-sky-400/70' : 'w-1 h-1.5 bg-white/15 hover:bg-white/30'" />
          
        <button @click="nextPage" :disabled="!hasNextPage"
          class="p-0.5 rounded-md transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          :class="[arrowsVisible && hasNextPage ? 'opacity-100 translate-y-0 text-white/40 hover:text-white hover:bg-white/[0.08] active:scale-90' : 'opacity-0 translate-y-1 pointer-events-none text-white/10']">
          <svg class="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" /></svg>
        </button>
      </div>
    </div>

    <ImagePreviewModal
      v-if="photoItems.length > 0"
      v-model="isImagePreviewOpen"
      :images="photoItems"
      :initial-index="currentPreviewIndex"
    />

    <CodePreviewModal
      v-if="currentFile"
      v-model="isFilePreviewOpen"
      :file-name="currentFile.label"
      :file-size="currentFile.size"
      :file-url="currentFile.src"
    />
  </div>
</template>