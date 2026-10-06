<script setup lang="ts">
import { usePinStore } from '@/stores/pinStore'
import { computed, nextTick, onMounted, ref } from 'vue'

const pinStore = usePinStore()

// 1. Инициализируем массив правильной длины сразу при загрузке
const code = ref<string[]>(
  Array(pinStore.isRegPin ? 4 : pinStore.pinLength).fill('')
)
const inputRefs = ref<HTMLInputElement[]>([])
const isError = ref(false)

const emits = defineEmits<{
  (e: 'verify', code: string): void
}>()

// Динамически вычисляем длину массива для стилей
const lenPin = computed(() => code.value.length)

// Динамический заголовок
const titleText = computed(() => {
  if (isError.value) return 'Неверный код'
  if (pinStore.isRegPin) return 'Придумайте код (4–8 цифр)'
  return 'Введите пин-код'
})

onMounted(() => {
  nextTick(() => {
    inputRefs.value[0]?.focus()
  })
})

const resetError = () => {
  isError.value = true
  // 2. Сбрасываем к правильной длине в зависимости от режима
  code.value = Array(pinStore.isRegPin ? 4 : pinStore.pinLength).fill('') 
  
  nextTick(() => {
    inputRefs.value[0]?.focus()
    setTimeout(() => { isError.value = false }, 1000)
  })
}

defineExpose({ resetError })

const verifyCode = () => {
  const fullCode = code.value.join('')
  if (fullCode.length >= 4) {
    emits('verify', fullCode)
  }
}

const handleInput = async (index: number, event: Event) => {
  isError.value = false 
  const target = event.target as HTMLInputElement
  const value = target.value.replace(/\D/g, '') 
  
  code.value[index] = value

  if (value) {
    // 3. Расширяем ячейки ТОЛЬКО в режиме регистрации нового пин-кода
    if (pinStore.isRegPin) {
      if (index === 3 && code.value.length === 4) {
        code.value.push('', '')
      } else if (index === 5 && code.value.length === 6) {
        code.value.push('', '')
      }
    }

    await nextTick()
    
    if (index < code.value.length - 1) {
      inputRefs.value[index + 1]?.focus()
    }
  }
}

const handleKeydown = async (index: number, event: KeyboardEvent) => {
  isError.value = false
  
  // Возврат фокуса и СУЖЕНИЕ массива при стирании (только при регистрации)
  if (event.key === 'Backspace' && !code.value[index] && index > 0) {
    if (pinStore.isRegPin) {
      if (index === 4 && code.value[4] === '' && code.value[5] === '') {
        code.value.splice(4, 2)
      } else if (index === 6 && code.value[6] === '' && code.value[7] === '') {
        code.value.splice(6, 2)
      }
    }

    await nextTick()
    
    const focusTarget = Math.min(index - 1, code.value.length - 1)
    inputRefs.value[focusTarget]?.focus()
  }
  
  if (event.key === 'Enter') {
    verifyCode()
  }
}

const handlePaste = (event: ClipboardEvent) => {
  event.preventDefault()
  isError.value = false
  const pastedData = event.clipboardData?.getData('text').replace(/\D/g, '').slice(0, 8)
  
  if (!pastedData) return

  // 4. Обязательно добавляем .fill('')
  if (!pinStore.isRegPin){
    code.value = Array(pinStore.pinLength).fill('')
  } else {
    if (pastedData.length > 6) code.value = Array(8).fill('')
    else if (pastedData.length > 4) code.value = Array(6).fill('')
    else code.value = Array(4).fill('')
  }
  
  for (let i = 0; i < pastedData.length; i++) {
    // Решение проблемы TypeScript: если pastedData[i] undefined, ставим пустую строку
    code.value[i] = pastedData[i] || ''
  }

  nextTick(() => {
    const focusIndex = Math.min(pastedData.length, code.value.length - 1)
    inputRefs.value[focusIndex]?.focus()
  })
}
</script>

<template>
  <div class="fixed inset-0 z-[55] flex justify-center items-center bg-sky-700/60 backdrop-blur-md p-4" @keydown.enter="verifyCode">
    
    <div 
      class="liquid-glass overflow-hidden flex flex-col items-center p-[var(--spacing-lg)] relative transition-all duration-300 ease-out"
      :class="[
        { 'animate-shake': isError },
        lenPin >= 8 ? 'w-full max-w-[500px]' : 'w-full max-w-[400px]'
      ]"
      style="border-radius: var(--radius-xl);"
    >
      
      <!-- Заголовок и иконка -->
      <div class="text-center mb-[var(--spacing-lg)] relative z-10 w-full">
        <div class="w-16 h-16 bg-[var(--color-surface-container-high)] rounded-full flex items-center justify-center mx-auto mb-4 liquid-glass transition-colors duration-300"
             :class="{ 'border-red-500 border': isError, 'border-[var(--color-accent)] border': pinStore.isRegPin && !isError }">
          <svg class="w-8 h-8 transition-colors duration-300" 
               :class="isError ? 'text-red-500' : 'text-[var(--color-accent)]'" 
               fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-8a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        
        <h2 class="font-semibold text-xl md:text-2xl transition-colors duration-300"
            :class="isError ? 'text-red-400' : 'text-[var(--color-on-surface)]'">
          {{ titleText }}
        </h2>
      </div>

      <!-- Поля ввода -->
      <div class="flex flex-wrap justify-center gap-2 mb-6 w-full relative z-10 min-h-[56px] transition-all duration-300">
        
        <div
          v-for="(digit, index) in code"
          :key="index"
          class="relative flex items-center justify-center transition-all duration-300"
          :class="pinStore.isRoundCode ? 'w-8 h-8' : 'w-11 h-14'"
        >
          
          <!-- 1. Красивый DIV для режима точек (опирается на состояние стора) -->
          <div
            v-if="pinStore.isRoundCode"
            class="absolute inset-0 rounded-full transition-all duration-300 pointer-events-none"
            style="box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.3);"
            :class="{
              'bg-[var(--color-accent)] shadow-[0_0_10px_rgba(78,168,255,0.4)]': code[index] !== '' && !isError,
              'bg-red-500 shadow-[0_0_10px_rgba(255,0,0,0.4)]': code[index] !== '' && isError,
              'bg-[var(--color-surface-container-highest)]': code[index] === ''
            }"
          ></div>

          <!-- 2. Настоящий инпут (ловит клики, фокус и клавиатуру) -->
          <input
            ref="inputRefs"
            v-model="code[index]"
            type="password"
            inputmode="numeric"
            maxlength="1"
            @input="handleInput(index, $event)"
            @keydown="handleKeydown(index, $event)"
            @paste="handlePaste"
            class="absolute inset-0 w-full h-full text-center outline-none transition-all duration-300"
            :class="{
              /* Стили для прямоугольников (если точки выключены) */
              'rounded-[var(--radius-md)] text-2xl border': !pinStore.isRoundCode,
              'border-red-500 shadow-[0_0_10px_rgba(255,0,0,0.3)] text-red-400': !pinStore.isRoundCode && isError,
              'border-[var(--color-accent)] shadow-[0_0_10px_rgba(78,168,255,0.2)]': !pinStore.isRoundCode && code[index] !== '' && !isError,
              'border-transparent': !pinStore.isRoundCode && code[index] === '' && !isError,
              'focus:border-[var(--color-accent)] focus:ring-1 focus:ring-[var(--color-accent)]': !pinStore.isRoundCode && !isError,

              /* Скрываем инпут, если включены точки */
              'opacity-0 cursor-text z-10': pinStore.isRoundCode
            }"
            :style="!pinStore.isRoundCode ? 'background-color: var(--color-surface-container-highest); box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.3); color: var(--color-on-surface);' : ''"
          />
          
        </div>
      </div>

      <!-- Кнопка Применить -->
      <button 
        @click="verifyCode"
        class="w-full py-3.5 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/20 text-sky-400 font-medium rounded-xl transition-all duration-200 active:scale-[0.98] shadow-sm relative z-10"
        :class="{'opacity-50 pointer-events-none': code.join('').length < 4}"
      >
        Применить
      </button>

    </div>
  </div>
</template>

<style scoped>
/* Анимация тряски при ошибке */
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-5px); }
  50% { transform: translateX(5px); }
  75% { transform: translateX(-5px); }
}
.animate-shake {
  animation: shake 0.4s ease-in-out;
}
</style>