	<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  modelValue: boolean
  size?: 'sm' | 'md'
}>(), {
  size: 'md'
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

// Останавливаем всплытие клика (.stop), чтобы не нажималась строка под тумблером
const toggle = (event: Event) => {
  event.stopPropagation()
  emit('update:modelValue', !props.modelValue)
}

// Динамические классы в зависимости от размера
const wrapperClasses = computed(() => {
  return props.size === 'sm' ? 'h-4 w-7' : 'h-5 w-9'
})

const knobClasses = computed(() => {
  if (props.size === 'sm') {
    return props.modelValue ? 'translate-x-3 h-3 w-3' : 'translate-x-0 h-3 w-3'
  }
  return props.modelValue ? 'translate-x-4 h-4 w-4' : 'translate-x-0 h-4 w-4'
})
</script>

<template>
  <div
    @click="toggle"
    class="relative inline-flex shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-300 ease-in-out"
    :class="[
      wrapperClasses,
      modelValue 
        ? 'bg-sky-500 shadow-[0_0_8px_rgba(14,165,233,0.4)]' 
        : 'bg-white/[0.06] hover:bg-white/[0.1]'
    ]"
  >
    <span
      class="pointer-events-none inline-block transform rounded-full bg-white shadow-sm transition duration-300 ease-in-out"
      :class="knobClasses"
    ></span>
  </div>
</template>