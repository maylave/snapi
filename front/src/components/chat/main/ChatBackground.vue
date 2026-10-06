<script lang="ts" setup>
import type { ChatBackground } from '@/types/message'

defineProps<{
  background: ChatBackground
}>()
</script>

<template>
  <div
    class="absolute inset-0 transition-all duration-500"
    :class="background.type === 'solid' ? '' : ''"
  >
    <!-- Если тип solid, цвет задается через inline style в родительском компоненте или здесь -->
    <div
      v-if="background.type === 'solid'"
      class="absolute inset-0"
      :style="{ backgroundColor: background.value }"
    ></div>

    <!-- Оверлей для изображений чтобы текст читался лучше -->
    <div v-if="background.type === 'image'" class="absolute inset-0 bg-background/40"></div>
  </div>
</template>
