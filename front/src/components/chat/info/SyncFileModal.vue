<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

const show = ref(false)
const fileData = ref<{ fileName: string; sizeMB: number; limitMB: number; blockId: string } | null>(null)

let removeListener: (() => void) | null = null

onMounted(() => {
  console.log('[MODAL-DEBUG] 🟢 Компонент SyncFileModal смонтирован и готов принимать файлы.')

  // Слушаем сигнал от бэкенда
  removeListener = window.api.sync.onFilePrompt((data) => {
    console.log('[MODAL-DEBUG] 📥 Получен сигнал на показ модалки от бэкенда:', data)
    fileData.value = data
    show.value = true 
  })
})

onUnmounted(() => {
  if (removeListener) removeListener()
})

const accept = () => {
  if (!fileData.value) return
  console.log(`[MODAL-DEBUG] ✅ Пользователь НАЖАЛ "Принять" для блока: ${fileData.value.blockId}`)
  window.api.sync.respondToFilePrompt(fileData.value.blockId, 'accept')
  closeModal()
}

const skip = () => {
  if (!fileData.value) return
  console.log(`[MODAL-DEBUG] ❌ Пользователь НАЖАЛ "Пропустить" для блока: ${fileData.value.blockId}`)
  window.api.sync.respondToFilePrompt(fileData.value.blockId, 'skip')
  closeModal()
}

const closeModal = () => {
  show.value = false
  fileData.value = null
}
</script>

<template>
  <Transition name="fade">
    <div v-if="show" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div class="bg-[#1a1b1e] border border-white/10 rounded-2xl p-6 w-[420px] shadow-2xl text-white">
        
        <div class="flex items-center gap-3 mb-3">
          <div class="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            ⚠️
          </div>
          <div>
            <h3 class="text-base font-semibold">Внимание: Большой файл</h3>
            <p class="text-xs text-white/40">Требуется подтверждение загрузки</p>
          </div>
        </div>
        
        <p class="text-sm text-white/70 mb-6 bg-white/5 p-3 rounded-xl border border-white/5">
          Файл <span class="text-sky-400 font-medium break-all">{{ fileData?.fileName }}</span> 
          весит <span class="text-white font-bold">{{ fileData?.sizeMB.toFixed(1) }} МБ</span>. 
          Это больше вашего лимита автозагрузки ({{ fileData?.limitMB }} МБ).
        </p>

        <div class="flex gap-3 justify-end">
          <button 
            @click="skip" 
            class="px-4 py-2 text-xs font-medium text-white/60 hover:text-white hover:bg-white/5 rounded-xl transition-colors"
          >
            Пропустить
          </button>
          <button 
            @click="accept" 
            class="px-4 py-2 text-xs font-medium bg-sky-500 text-white rounded-xl hover:bg-sky-400 transition-all shadow-lg shadow-sky-500/20"
          >
            Принять файл
          </button>
        </div>

      </div>
    </div>
  </Transition>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>