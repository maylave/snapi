<script lang="ts" setup>
import { computed } from 'vue'

const props = defineProps<{
  colors: string[]
}>()

const emit = defineEmits<{
  copy: [color: string]
}>()

const height = computed(() => {
  const baseHeight = 280
  const extraColors = Math.max(0, props.colors.length - 4)
  return `${baseHeight + extraColors * 60}px`
})

const handleCopy = (color: string) => {
  navigator.clipboard.writeText(color)
  emit('copy', color)
}
</script>

<template>
  <div
    class="group relative w-[280px] rounded-lg overflow-hidden shadow-lg cursor-pointer transform transition-transform hover:scale-[1.02] rounded-bl-none"
    :style="{ height }"
  >
    <div class="flex flex-col w-full h-full">
      <div
        v-for="color in props.colors"
        :key="color"
        class="flex-1 w-full relative flex items-center justify-center group/color transition-all duration-300"
        :style="{ backgroundColor: color }"
        @click.stop="handleCopy(color)"
      >
        <div
          class="absolute inset-0 bg-black/40 opacity-0 group-hover/color:opacity-100 transition-opacity duration-200 flex items-center justify-center backdrop-blur-[2px]"
        >
          <span class="text-white font-mono font-bold text-lg drop-shadow-md select-none">
            {{ color.toUpperCase() }}
          </span>
        </div>
      </div>
    </div>

    <slot name="time"></slot>
  </div>
</template>
