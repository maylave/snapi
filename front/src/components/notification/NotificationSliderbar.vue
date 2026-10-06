<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  progress?: number      // Процент загрузки (от 0 до 100)
  indeterminate?: boolean // Режим бесконечной загрузки (пульсация)
}>(), {
  progress: 0,
  indeterminate: false
})

// Защита от выхода за пределы 0-100
const normalizedProgress = computed(() => {
  return Math.min(Math.max(props.progress, 0), 100)
})
</script>

<template>
  <!-- Фон (трек) -->
  <div class="bg-[var(--color-surface-container-highest)] shadow-inner h-2 w-full rounded-xl overflow-hidden relative">
    
    <!-- Индикатор загрузки -->
    <div 
      class="h-full rounded-xl transition-all duration-300 ease-out bg-[var(--color-accent)] relative overflow-hidden"
      :class="{ 
        'w-full animate-pulse opacity-70': indeterminate 
      }"
      :style="!indeterminate ? `width: ${normalizedProgress}%` : ''"
    >
      <!-- Декоративный переливающийся блик (Shimmer) -->
      <div 
        v-if="!indeterminate"
        class="absolute top-0 left-0 w-full h-full bg-gradient-to-r from-transparent via-white/30 to-transparent -skew-x-12 animate-shimmer"
      ></div>
    </div>
    
  </div>
</template>

<style scoped>
/* Анимация красивого блика, пробегающего по прогресс-бару */
.animate-shimmer {
  animation: shimmer 2s infinite;
}

@keyframes shimmer {
  0% { transform: translateX(-100%) skewX(-12deg); }
  100% { transform: translateX(200%) skewX(-12deg); }
}
</style>