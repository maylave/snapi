<script setup lang="ts">
import { Download, FolderOpen, LoaderCircle } from "lucide-vue-next";
import { useDownload } from "@/composables/useDownload";

defineOptions({ inheritAttrs: false });
const props = defineProps<{ url: string; name: string; showLabel?: boolean }>();
const { saved, error, busy, label, download } = useDownload(() => props.url);
</script>

<template>
  <button v-bind="$attrs" type="button" class="inline-flex items-center justify-center gap-2"
    :disabled="busy || !url" :title="saved ? label : 'Скачать файл'"
    :aria-label="saved ? label : 'Скачать файл'" @click.stop="download(name)">
    <LoaderCircle v-if="busy" class="animate-spin" :size="17" />
    <FolderOpen v-else-if="saved" :size="17" />
    <Download v-else :size="17" />
    <span v-if="showLabel">{{ saved ? label : 'Скачать' }}</span>
  </button>
  <span v-if="error" role="alert" class="absolute inset-x-2 top-16 z-50 rounded-lg bg-black/90 p-2 text-center text-xs text-white">{{ error }}</span>
</template>
