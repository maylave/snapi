<script lang="ts" setup>
import { useChatBackgroundStore } from '@/stores/chatBackground'
import { computed } from 'vue'

const bgStore = useChatBackgroundStore()

const standardBackgrounds = computed(() =>
  bgStore.allBackgrounds.filter((bg) => !bg.id.startsWith('custom-')),
)

const triggerUpload = () => {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.onchange = (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    bgStore.setBackgroundImage(file, file.name)
  }
  input.click()
}
</script>

<template>
  <div>
    <div class="grid grid-cols-3 gap-1.5 px-3 pb-2 pt-2">
      <button
        v-for="bg in standardBackgrounds"
        :key="bg.id"
        @click="bgStore.selectBackground(bg)"
        :style="bg.preview ? { background: bg.preview } : bg.type === 'solid' ? { background: bg.value } : {}"
        class="relative aspect-square rounded-lg border-2 transition-transform active:scale-95 focus:outline-none"
        :class="bgStore.isCurrent(bg) ? 'border-sky-400' : 'border-white/10'"
      >
        <span class="absolute inset-x-0 bottom-0 text-[8px] text-white bg-black/60 p-1 truncate">{{ bg.name }}</span>
      </button>
    </div>
    
    <div class="px-3 pb-3 pt-1 border-t border-white/[0.06]">
      <button @click="triggerUpload" class="w-full py-2 bg-sky-500/10 text-sky-300 text-[10px] rounded-lg hover:bg-sky-500/20 transition-colors focus:outline-none">
        Загрузить своё фото
      </button>
    </div>
  </div>
</template>