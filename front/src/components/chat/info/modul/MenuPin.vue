<script lang="ts" setup>
import Toggle from '@/components/UI/Toggle.vue'
import { usePinStore } from '@/stores/pinStore'

const pinStore = usePinStore()
</script>

<template>
  <div class="flex flex-col gap-1 px-3 py-3">
    <button
      @click="pinStore.startSetPin"
      class="w-full py-2 mb-1 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/20 rounded-xl text-xs font-medium text-sky-400 transition-all duration-200 active:scale-[0.98] shadow-sm focus:outline-none"
    >
      Изменить пинкод
    </button>

    <div @click.stop="pinStore.setRoundPin(!pinStore.isRoundCode)" class="flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer hover:bg-white/[0.04] transition-colors">
      <span class="text-xs font-medium text-slate-300">Стиль iOS (точки)</span>
      <Toggle :model-value="pinStore.isRoundCode" @update:model-value="(val) => pinStore.setRoundPin(val)" @click.stop size="sm" />
    </div>

    <div @click.stop="pinStore.setLockOnReload(!pinStore.lockOnReload)" class="flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer hover:bg-white/[0.04] transition-colors">
      <span class="text-xs font-medium text-slate-300">Блок. при входе</span>
      <Toggle :model-value="pinStore.lockOnReload" @update:model-value="(val) => pinStore.setLockOnReload(val)" @click.stop size="sm" />
    </div>

    <div class="h-px w-full bg-white/[0.06] my-1"></div>

    <div class="px-3 py-2 bg-white/[0.02] rounded-lg border border-white/[0.04]">
      <div @click.stop="pinStore.setAutoLock(!pinStore.autoLockEnabled)" class="flex justify-between items-center cursor-pointer">
        <span class="text-xs text-slate-300 font-medium">Автоблокировка</span>
        <Toggle :model-value="pinStore.autoLockEnabled" @update:model-value="(val) => pinStore.setAutoLock(val)" @click.stop size="sm" />
      </div>
      
      <div v-show="pinStore.autoLockEnabled" class="mt-3 transition-all duration-300 ease-in-out">
        <div class="flex justify-between text-[10px] text-white/50 mb-2">
          <span>Тайм-аут</span>
          <span class="text-sky-400 font-bold">{{ pinStore.lockTimeoutMinutes }} мин</span>
        </div>
        <input
          type="range" min="1" max="60"
          :value="pinStore.lockTimeoutMinutes"
          @input="pinStore.setLockTimeout(Number(($event.target as HTMLInputElement).value))"
          class="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-sky-400 outline-none hover:bg-white/20 transition-all"
        />
      </div>
    </div>
  </div>
</template>