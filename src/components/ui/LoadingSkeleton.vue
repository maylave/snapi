<script setup lang="ts">
defineProps<{
  label: string;
  variant?: "message" | "code" | "file" | "image";
}>();
</script>

<template>
  <div role="status" :aria-label="label" class="min-w-0">
    <div aria-hidden="true" class="space-y-2 motion-safe:animate-pulse">
      <div v-if="variant === 'image'" class="aspect-video w-full rounded-lg bg-current opacity-10"></div>
      <div v-else-if="variant === 'file'" class="flex items-center gap-2">
        <span class="size-8 shrink-0 rounded-lg bg-current opacity-15"></span>
        <span class="h-2 w-24 rounded bg-current opacity-15"></span>
      </div>
      <div v-else :class="{ 'font-mono': variant === 'code' }" class="space-y-2">
        <div class="h-2 w-3/4 rounded bg-current opacity-15"></div>
        <div :class="variant === 'code' ? 'ml-3 w-1/2' : 'w-2/5'" class="h-2 rounded bg-current opacity-10"></div>
        <div v-if="variant === 'code'" class="h-2 w-1/3 rounded bg-current opacity-15"></div>
      </div>
    </div>
  </div>
</template>
