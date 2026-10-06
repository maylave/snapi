<!-- src/components/sync/ChatSelectionModal.vue -->
<script lang="ts" setup>
import { ref, watch } from 'vue'

const props = defineProps<{
  show: boolean
  deviceName: string
  availableChats: Array<{ id: string, title: string }>
  modelValue: string[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string[]): void
  (e: 'close'): void
}>()


const localSelected = ref<string[]>([])

// Синхронизируем пропсы с локальным состоянием при открытии окна
watch(() => props.modelValue, (newVal) => {
  localSelected.value = [...(newVal || [])]
}, { deep: true, immediate: true })

const saveAndClose = () => {
  emit('update:modelValue', localSelected.value) 
  emit('close')
}
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div v-if="show" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
       <div class="w-full max-w-80 liquid-glass rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          
          <div class="p-4 border-b border-white/5">
            <h3 class="text-sm font-semibold text-white">Выбор чатов</h3>
            <p class="text-[10px] text-white/50 mt-0.5">Устройство: {{ deviceName }}</p>
          </div>

          <!-- Список чатов с чекбоксами -->
          <div class="p-2 max-h-60 overflow-y-auto space-y-1">
            <label 
              v-for="chat in availableChats" 
              :key="chat.id"
              class="flex items-center gap-3 p-2 rounded-lg hover:bg-white/5 cursor-pointer transition-colors"
            >
              <input 
                type="checkbox" 
                :value="chat.id"
                v-model="localSelected"
                class="w-4 h-4 rounded accent-[var(--color-accent)] bg-black border-white/20"
              >
              <span class="text-xs text-white/90">{{ chat.title }}</span>
            </label>
            
            <p v-if="availableChats.length === 0" class="text-xs text-white/40 p-4 text-center">
              Нет доступных чатов
            </p>
          </div>

          <!-- Кнопки действий -->
          <div class="p-4 border-t border-white/5 flex gap-2">
            <button @click="emit('close')" class="flex-1 py-2 text-xs font-medium text-white/50 hover:bg-white/5 rounded-lg transition-all">
              Отмена
            </button>
            <button @click="saveAndClose" class="flex-1 py-2 text-xs font-medium bg-sky-500/60 text-white rounded-lg hover:brightness-110 transition-all shadow-md shadow-[var(--color-accent)]/20">
              Готово
            </button>
          </div>

        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* Скроллбар */
::-webkit-scrollbar { width: 4px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.1); border-radius: 2px; }
::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.2); }

/* Анимации модалки */
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
  transform: scale(0.95);
}
</style>