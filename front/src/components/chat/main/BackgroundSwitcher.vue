<script lang="ts" setup>
import { useChatBackgroundStore } from '@/stores/chatBackground'
import { ref } from 'vue'

const bgStore = useChatBackgroundStore()

const isOpen = ref(false)
const bgInput = ref<HTMLInputElement | null>(null)

function triggerUpload() {
  bgInput.value?.click()
}

function handleFileChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) {
    const reader = new FileReader()
    reader.onload = (ev) => {
      const url = ev.target?.result as string
      bgStore.addCustomBackground(url, file.name)
    }
    reader.readAsDataURL(file)
  }
  ;(e.target as HTMLInputElement).value = ''
}

function selectBackground(bg: Parameters<typeof bgStore.selectBackground>[0]) {
  bgStore.selectBackground(bg)
}

function removeCustom(id: string, e: Event) {
  e.stopPropagation()
  bgStore.removeCustomBackground(id)
}

function togglePanel() {
  isOpen.value = !isOpen.value
}

// Закрытие по клику вне
function onBackdropClick() {
  isOpen.value = false
}
</script>

<template>
  <div class="absolute top-20 right-4 z-30">
    <!-- Кнопка -->
    <button
      @click="togglePanel"
      class="p-3 rounded-full bg-slate-900/10 backdrop-blur-2xl border border-white/5 hover:bg-slate-800/80 transition-all duration-200 group shadow-lg"
      :class="isOpen ? 'bg-sky-500/20 border-sky-400/30' : ''"
      title="Сменить фон"
    >
      <svg
        class="w-5 h-5 transition-colors duration-200"
        :class="isOpen ? 'text-sky-400' : 'text-slate-300 group-hover:text-sky-400'"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
        />
      </svg>
    </button>

    <!-- Бэкдроп для закрытия по клику вне -->
    <Transition name="backdrop">
      <div
        v-if="isOpen"
        class="fixed inset-0 z-[-1]"
        @click="onBackdropClick"
      />
    </Transition>

    <!-- Панель выбора фона -->
    <Transition name="panel">
      <div
        v-if="isOpen"
        class="absolute top-14 right-0 w-72 bg-slate-900/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
      >
        <!-- Заголовок -->
        <div class="px-4 pt-4 pb-3 flex items-center justify-between">
          <h3 class="text-sm font-semibold text-slate-200">Выберите фон</h3>
          <button
            @click="isOpen = false"
            class="p-1 rounded-md text-white/20 hover:text-white/50 hover:bg-white/[0.05] transition-all duration-200"
          >
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Скроллимая область -->
        <div class="max-h-80 overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent px-4 pb-3">

          <!-- Стандартные фоны -->
          <p class="text-[10px] font-semibold text-white/25 uppercase tracking-wider mb-2">Стандартные</p>
          <div class="grid grid-cols-3 gap-2 mb-3">
            <button
              v-for="bg in bgStore.allBackgrounds.filter(b => !b.id.startsWith('custom-'))"
              :key="bg.id"
              @click="selectBackground(bg)"
              class="relative aspect-square rounded-xl overflow-hidden border-2 transition-all duration-200 hover:scale-105 active:scale-95"
              :class="
                bgStore.isCurrent(bg)
                  ? 'border-sky-400 shadow-lg shadow-sky-400/20'
                  : 'border-white/10 hover:border-white/30'
              "
              :style="
                bg.preview
                  ? { background: bg.preview }
                  : bg.type === 'solid'
                    ? { background: bg.value }
                    : {}
              "
              :title="bg.name"
            >
              <!-- Галочка -->
              <Transition name="check">
                <div
                  v-if="bgStore.isCurrent(bg)"
                  class="absolute inset-0 flex items-center justify-center bg-black/20"
                >
                  <div class="w-5 h-5 rounded-full bg-sky-400 flex items-center justify-center shadow-lg">
                    <svg class="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                </div>
              </Transition>
              <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-1">
                <span class="text-[9px] text-white font-medium leading-tight block truncate">{{ bg.name }}</span>
              </div>
            </button>
          </div>

          <!-- Кастомные фоны (галерея пользователя) -->
          <template v-if="bgStore.customBackgrounds.length > 0">
            <div class="h-px bg-white/[0.06] mb-3" />
            <p class="text-[10px] font-semibold text-white/25 uppercase tracking-wider mb-2">Мои фоны</p>
            <div class="grid grid-cols-3 gap-2 mb-3">
              <div
                v-for="bg in bgStore.customBackgrounds"
                :key="bg.id"
                class="relative aspect-square rounded-xl overflow-hidden border-2 group transition-all duration-200"
                :class="
                  bgStore.isCurrent(bg)
                    ? 'border-sky-400 shadow-lg shadow-sky-400/20'
                    : 'border-white/10 hover:border-white/30'
                "
              >
                <!-- Клик по фону — выбрать -->
                <button
                  @click="selectBackground(bg)"
                  class="absolute inset-0 w-full h-full cursor-pointer"
                  :style="{ backgroundImage: `url(${bg.value})`, backgroundSize: 'cover', backgroundPosition: 'center' }"
                />

                <!-- Галочка -->
                <Transition name="check">
                  <div
                    v-if="bgStore.isCurrent(bg)"
                    class="absolute inset-0 flex items-center justify-center bg-black/20 pointer-events-none"
                  >
                    <div class="w-5 h-5 rounded-full bg-sky-400 flex items-center justify-center shadow-lg">
                      <svg class="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  </div>
                </Transition>

                <!-- Кнопка удаления (появляется при hover) -->
                <button
                  @click="removeCustom(bg.id, $event)"
                  class="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-500/80 hover:bg-red-500 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 z-10"
                  title="Удалить"
                >
                  <svg class="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>

                <!-- Название -->
                <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-1 pointer-events-none">
                  <span class="text-[9px] text-white font-medium leading-tight block truncate">{{ bg.name }}</span>
                </div>
              </div>
            </div>
          </template>
        </div>

        <!-- Загрузка -->
        <div class="px-4 pb-4 pt-2 border-t border-white/[0.06]">
          <button
            @click="triggerUpload"
            class="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-400/30 hover:border-sky-400/50 rounded-xl text-sky-300 text-sm font-medium transition-all duration-200 active:scale-[0.98]"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            Загрузить своё фото
          </button>
          <input
            ref="bgInput"
            type="file"
            accept="image/*"
            @change="handleFileChange"
            class="hidden"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
/* Панель */
.panel-enter-active,
.panel-leave-active {
  transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
.panel-enter-from,
.panel-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.95);
}

/* Бэкдроп */
.backdrop-enter-active,
.backdrop-leave-active {
  transition: opacity 0.2s ease;
}
.backdrop-enter-from,
.backdrop-leave-to {
  opacity: 0;
}

/* Галочка */
.check-enter-active {
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.check-leave-active {
  transition: all 0.15s ease;
}
.check-enter-from,
.check-leave-to {
  opacity: 0;
  transform: scale(0);
}
</style>