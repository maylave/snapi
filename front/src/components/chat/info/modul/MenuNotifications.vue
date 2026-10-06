<script lang="ts" setup>
import Toggle from '@/components/UI/Toggle.vue'
import { ref } from 'vue'

// В будущем эту логику тоже можно вынести в стор (например, useSettingsStore)
const notifSettings = ref({
  sound: true,
  popup: false,
})
</script>

<template>
  <div class="flex flex-col gap-1 px-2 py-2">
    
    <div 
      @click="notifSettings.sound = !notifSettings.sound"
      class="flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors"
    >
      <span class="text-xs font-medium text-slate-300">Звук уведомлений</span>
      <Toggle v-model="notifSettings.sound" @click.stop size="sm" />
    </div>

    <div 
      @click="notifSettings.popup = !notifSettings.popup"
      class="flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors"
    >
      <span class="text-xs font-medium text-slate-300">Всплывающие окна</span>
      <Toggle v-model="notifSettings.popup" @click.stop size="sm" />
    </div>

  </div>
</template>