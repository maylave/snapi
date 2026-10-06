<script lang="ts" setup>
import Toggle from '@/components/UI/Toggle.vue'
import { ref } from 'vue'

const graphicsSettings = ref({
  animations: true,
  blurEffects: true,
  compactMode: false
})
</script>

<template>
  <div class="flex flex-col gap-1 px-2 py-2">
    
    <div 
      @click="graphicsSettings.animations = !graphicsSettings.animations"
      class="flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors"
    >
      <span class="text-xs font-medium text-slate-300">Анимации интерфейса</span>
      <Toggle v-model="graphicsSettings.animations" @click.stop size="sm" />
    </div>

    <div 
      @click="graphicsSettings.blurEffects = !graphicsSettings.blurEffects"
      class="flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors"
    >
      <span class="text-xs font-medium text-slate-300">Эффекты размытия (Blur)</span>
      <Toggle v-model="graphicsSettings.blurEffects" @click.stop size="sm" />
    </div>

    <div class="h-px w-full bg-white/[0.06] my-1"></div>

    <div 
      @click="graphicsSettings.compactMode = !graphicsSettings.compactMode"
      class="flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors"
    >
      <span class="text-xs font-medium text-slate-300">Компактный вид чата</span>
      <Toggle v-model="graphicsSettings.compactMode" @click.stop size="sm" />
    </div>

  </div>
</template>