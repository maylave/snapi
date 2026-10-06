<script setup lang="ts">
const activeTab = defineModel<'media' | 'settings' | 'devices'>('activeTab');

// Выносим длинные SVG-пути в объект
const icons = {
  media: [
    "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
  ],
  settings: [
    "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z",
    "M15 12a3 3 0 11-6 0 3 3 0 016 0z"
  ],
  devices: [
    "M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
  ]
};
</script>

<template>
  <div class="shrink-0 px-4 pb-4 pt-2">
      <div class="relative flex p-1 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
        
        <!-- Ползунок фона -->
        <div
          class="absolute top-1 bottom-1 w-[calc(33.333%-4px)] rounded-xl bg-white/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.3)] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          :class="{
            'left-1': activeTab === 'media',
            'left-[calc(33.333%+2px)]': activeTab === 'settings',
            'left-[calc(66.666%+2px)]': activeTab === 'devices',
          }"
        />
        
        <!-- Вкладка: Медиа -->
        <button
          @click="activeTab = 'media'"
          class="relative z-10 flex-1 py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-colors duration-200 group"
          :class="activeTab === 'media' ? 'text-white' : 'text-white/30 hover:text-white/50'"
        >
          <svg class="w-3.5 h-3.5 transition-transform duration-300" :class="activeTab === 'media' ? 'scale-110' : 'group-hover:scale-110'" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path v-for="(d, i) in icons.media" :key="i" stroke-linecap="round" stroke-linejoin="round" :d="d" />
          </svg>
          <span class="text-xs font-medium">Медиа</span>
        </button>
        
        <!-- Вкладка: Настройки -->
        <button
          @click="activeTab = 'settings'"
          class="relative z-10 flex-1 py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-colors duration-200 group"
          :class="activeTab === 'settings' ? 'text-white' : 'text-white/30 hover:text-white/50'"
        >
          <svg class="w-3.5 h-3.5 transition-transform duration-300" :class="activeTab === 'settings' ? 'rotate-90 scale-110' : 'group-hover:rotate-45'" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path v-for="(d, i) in icons.settings" :key="i" stroke-linecap="round" stroke-linejoin="round" :d="d" />
          </svg>
          <span class="text-xs font-medium">Настройки</span>
        </button>
        
        <!-- Вкладка: Устройства -->
        <button
          @click="activeTab = 'devices'"
          class="relative z-10 flex-1 py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-colors duration-200 group"
          :class="activeTab === 'devices' ? 'text-white' : 'text-white/30 hover:text-white/50'"
        >
          <svg class="w-3.5 h-3.5 transition-transform duration-300" :class="activeTab === 'devices' ? 'scale-110' : 'group-hover:scale-110'" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path v-for="(d, i) in icons.devices" :key="i" stroke-linecap="round" stroke-linejoin="round" :d="d" />
          </svg>
          <span class="text-xs font-medium">Устройства</span>
        </button>

      </div>
    </div>
</template>