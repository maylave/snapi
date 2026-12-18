<!-- src/components/ChatHome/message/blocks/AudioBlock.vue -->
<script setup lang="ts">
import AttachmentDownload from "@/components/ui/AttachmentDownload.vue";
import type { AudioContent } from "@/types/message";

defineProps<{
  block: AudioContent;
}>();
</script>

<template>
  <div class="relative flex items-center gap-2 px-3 py-2 min-w-[240px]">
    <audio :src="block.url" controls controlslist="nodownload" class="min-w-0 flex-1 h-9" />
    <AttachmentDownload :url="block.url" name="Аудио" class="size-9 shrink-0 rounded-full hover:bg-white/10" />
  </div>
</template>
