<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { coreApi } from './api'
import { runScript } from './scriptPackage'

const props = defineProps<{ title: string; buttons: string[]; source: string }>()
const emit = defineEmits<{ close: [] }>()
const busy = ref(false)
const error = ref('')
let mounted = true
onUnmounted(() => { mounted = false })

async function choose(button: string) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const text = await runScript(props.source, button)
    if (!mounted) return
    coreApi.input.insertText(text)
    emit('close')
  } catch {
    error.value = 'Не удалось выполнить команду плагина'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="panel-glass mb-2 rounded-xl p-3">
    <header class="mb-2 flex items-center justify-between">
      <strong>{{ title }}</strong>
      <button type="button" aria-label="Закрыть панель" @click="emit('close')">×</button>
    </header>
    <div class="flex flex-wrap gap-2">
      <button v-for="button in buttons" :key="button" type="button" :disabled="busy"
        class="rounded-lg bg-sky-500/15 px-3 py-2 text-sm hover:bg-sky-500/25" @click="choose(button)">
        {{ button }}
      </button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
