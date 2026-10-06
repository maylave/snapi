<script setup lang="ts">
import { computed } from 'vue'
import { getFileTypeDefinition } from '@/config/fileTypeConfig'
import type { FileKind, TagMatch } from '@/types/message'
const emit = defineEmits<{
  (e: 'open'): void
  (e: 'download'): void
  (e: 'contextmenu', event: MouseEvent): void
}>()
const props = defineProps<{
  fileName: string
  fileType: FileKind
  fileSize?: string
  fileUrl?: string
  textContent?: string
  fileTags?: TagMatch[]
  fileColors?: string[]
}>()

const definition = computed(() => getFileTypeDefinition(props.fileType))

const previewProps = computed(() => ({
  fileName: props.fileName,
  fileSize: props.fileSize,
  fileUrl: props.fileUrl,
  textContent: props.textContent,
  fileTags: props.fileTags,
  fileColors: props.fileColors,
  icon: definition.value.icon,
}))
</script>

<template>
  <component
    :is="definition.preview"
    v-bind="previewProps"
    @open="emit('open')"
    @download="emit('download')"
    @contextmenu="emit('contextmenu', $event)"
  />
</template>
