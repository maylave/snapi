<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  fileName: string
  fileSize?: string
  fileUrl?: string
  icon: Component
}>()

const emit = defineEmits<{
  (e: 'open'): void
  (e: 'contextmenu', event: MouseEvent): void
}>()
</script>

<template>
  <div>
    <div v-if="fileUrl" class="rounded-lg overflow-hidden rounded-bl-none max-w-80">
      <img
        :src="fileUrl"
        :alt="fileName"
        class="block w-full h-auto cursor-pointer"
        @click="emit('open')"
        @contextmenu.prevent="emit('contextmenu', $event)"
      />
    </div>

    <div v-else class="flex items-center gap-3">
      <span class="w-8 h-8 shrink-0 text-white/90">
        <component :is="icon" />
      </span>

      <div class="flex-1 min-w-0">
        <p class="text-sm font-medium truncate">
          {{ fileName }}
        </p>
      </div>
    </div>
  </div>
</template>
