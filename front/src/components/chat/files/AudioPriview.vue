<script lang="ts" setup>
import { ref, onMounted, onBeforeUnmount, computed, watch } from 'vue'

const props = defineProps<{
  fileUrl: string
  fileName?: string
  fileSize?: string
}>()

const BAR_COUNT = 24

const audioEl = ref<HTMLAudioElement | null>(null)
const isPlaying = ref(false)
const isLoading = ref(true)
const hasError = ref(false)
const currentTime = ref(0)
const duration = ref(0)

// Статичная волна (реальная форма звука)
const staticLevels = ref<number[]>(Array(BAR_COUNT).fill(0.15))
// Динамическая волна (то, что мы видим)
const displayLevels = ref<number[]>(Array(BAR_COUNT).fill(0.15))

let animationFrameId: number | null = null
let frameCounter = 0 // Счетчик кадров для замедления анимации

const progress = computed(() => (duration.value > 0 ? currentTime.value / duration.value : 0))

const formatTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

async function buildWaveform() {
  try {
    const response = await fetch(props.fileUrl)
    const arrayBuffer = await response.arrayBuffer()

    const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext
    const audioCtx = new AudioContextCtor()
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer)

    const channelData = audioBuffer.getChannelData(0)
    const blockSize = Math.floor(channelData.length / BAR_COUNT)
    const levels: number[] = []

    for (let i = 0; i < BAR_COUNT; i++) {
      const start = i * blockSize
      let peak = 0
      for (let j = 0; j < blockSize; j++) {
        const value = Math.abs(channelData[start + j] ?? 0)
        if (value > peak) peak = value
      }
      // Нормализация: делаем минимум 0.2, максимум 1.0
      levels.push(Math.max(0.2, Math.min(1, peak * 1.5)))
    }

    staticLevels.value = levels
    displayLevels.value = [...levels]
    audioCtx.close()
  } catch (e) {
    console.error('AudioPreview: waveform error', e)
  } finally {
    isLoading.value = false
  }
}

// Генератор "живой" волны
function generateLiveLevels() {
  return staticLevels.value.map((baseLevel, index) => {
    // Используем синус от индекса + случайность, чтобы создать "волну" по всему массиву
    // Это предотвращает эффект "дергающейся одной точки"
    const wave = Math.sin(Date.now() / 200 + index * 0.5) * 0.2
    const randomJitter = (Math.random() - 0.5) * 0.3

    // Базовый уровень + волна + джиттер
    let newValue = baseLevel + wave + randomJitter

    // Ограничиваем диапазон
    return Math.max(0.15, Math.min(1, newValue))
  })
}

function animate() {
  if (!isPlaying.value) return

  frameCounter++
  // Обновляем визуализацию каждый 3-й кадр (~20 FPS вместо 60)
  // Это дает CSS transition время сработать плавно
  if (frameCounter % 3 === 0) {
    displayLevels.value = generateLiveLevels()
  }

  animationFrameId = requestAnimationFrame(animate)
}

function togglePlay() {
  if (!audioEl.value || hasError.value) return
  if (isPlaying.value) {
    audioEl.value.pause()
  } else {
    audioEl.value.play().catch((e) => {
      console.error('AudioPreview: play error', e)
      hasError.value = true
    })
  }
}

function onTimeUpdate() {
  if (audioEl.value) currentTime.value = audioEl.value.currentTime
}

function onLoadedMetadata() {
  if (audioEl.value) duration.value = audioEl.value.duration || 0
}

function onEnded() {
  isPlaying.value = false
  currentTime.value = 0
  displayLevels.value = [...staticLevels.value]
}

function onError() {
  hasError.value = true
  isLoading.value = false
}

function seekTo(index: number) {
  // Проверка: есть ли элемент, известна ли длительность, и является ли она конечным числом
  if (!audioEl.value || !duration.value || !Number.isFinite(duration.value) || hasError.value) {
    console.warn('AudioPreview: Невозможно перемотать, длительность неизвестна')
    return
  }

  const ratio = (index + 0.5) / BAR_COUNT
  const newTime = ratio * duration.value

  // Дополнительная защита перед присвоением
  if (Number.isFinite(newTime)) {
    audioEl.value.currentTime = newTime
  }
}

watch(isPlaying, (playing) => {
  if (playing) {
    frameCounter = 0
    animate()
  } else {
    if (animationFrameId) cancelAnimationFrame(animationFrameId)
    // Плавный возврат к статичной форме
    displayLevels.value = [...staticLevels.value]
  }
})

onMounted(() => {
  buildWaveform()
})

onBeforeUnmount(() => {
  if (animationFrameId) cancelAnimationFrame(animationFrameId)
  audioEl.value?.pause()
})
</script>

<template>
  <div
    class="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 min-w-[240px] hover:bg-white/10 transition-colors group rounded-bl-none"
  >
    <audio
      ref="audioEl"
      :src="fileUrl"
      preload="metadata"
      @play="isPlaying = true"
      @pause="isPlaying = false"
      @timeupdate="onTimeUpdate"
      @loadedmetadata="onLoadedMetadata"
      @ended="onEnded"
      @error="onError"
      class="hidden"
    />

    <!-- Кнопка Play/Pause -->
    <button
      @click="togglePlay"
      :disabled="isLoading || hasError"
      class="flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-full bg-sky-500 hover:bg-sky-400 disabled:bg-slate-700 disabled:cursor-not-allowed text-white transition-all active:scale-95 shadow-lg shadow-sky-500/20"
    >
      <svg v-if="isLoading" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
      </svg>
      <svg
        v-else-if="hasError"
        class="w-4 h-4"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M6 18L18 6M6 6l12 12"
        />
      </svg>
      <svg v-else-if="isPlaying" class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
        <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
      </svg>
      <svg v-else class="w-4 h-4 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
        <path d="M8 5v14l11-7z" />
      </svg>
    </button>

    <!-- Визуализация -->
    <div class="flex-1 flex flex-col gap-1.5 min-w-0">
      <div v-if="hasError" class="text-xs text-red-400 pl-1">Ошибка аудио</div>
      <template v-else>
        <!-- Контейнер для полосок -->
        <div class="flex items-end justify-between gap-[2px] h-8 cursor-pointer" @click.self="">
          <div
            v-for="(level, index) in displayLevels"
            :key="index"
            @click="seekTo(index)"
            class="flex-1 rounded-sm transition-all duration-200 ease-out"
            :class="[
              index / BAR_COUNT <= progress
                ? 'bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.6)]'
                : 'bg-white/20 group-hover:bg-white/30',
            ]"
            :style="{ height: `${level * 100}%` }"
          ></div>
        </div>

        <!-- Таймеры и размер -->
        <div
          class="flex items-center justify-between text-[10px] font-medium text-slate-400 px-0.5 select-none"
        >
          <span class="tabular-nums">{{ formatTime(currentTime) }}</span>
          <span class="text-slate-500" v-if="fileSize">{{ fileSize }}</span>
          <span class="tabular-nums">{{ formatTime(duration) }}</span>
        </div>
      </template>
    </div>
  </div>
</template>
