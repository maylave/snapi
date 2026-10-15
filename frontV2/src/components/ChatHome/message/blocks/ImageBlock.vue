<!-- src/components/ChatHome/message/blocks/ImageBlock.vue -->
<script setup lang="ts">
import type { Message } from "@/types/message";

type ImageBlockType = Extract<Message["content"][number], { type: "image" }>;

defineProps<{
  block: ImageBlockType;
}>();
</script>

<template>
  <div class="relative overflow-hidden max-w-[280px] sm:max-w-[320px] rounded-lg">
    <img
      :src="block.url"
      :alt="block.alt || 'Изображение'"
      class="w-full h-auto object-cover max-h-[300px] block transition-transform duration-200 hover:scale-[1.01] cursor-pointer"
      loading="lazy"
    />
  </div>
</template>
