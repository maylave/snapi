<script lang="ts" setup>
import Toggle from '@/components/UI/Toggle.vue'

defineProps<{
  icon: string
  title: string
  isExpanded: boolean
  hasToggle?: boolean
  toggleValue?: boolean
  rightText?: string
}>()

const emit = defineEmits<{
  click: []
  'update:toggle': [value: boolean]
}>()
</script>

<template>
  <div class="w-full">
    <!-- Главная кнопка пункта меню -->
    <button
      @click="emit('click')"
      class="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-white/[0.05] transition-all duration-200 group focus:outline-none"
      :class="isExpanded ? 'bg-white/[0.05] rounded-b-none' : ''"
    >
      <div class="flex items-center gap-3">
        <div
          class="w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-300"
          :class="isExpanded ? 'bg-sky-500/20 text-sky-400 scale-110' : 'bg-white/[0.06] text-white/50 group-hover:text-white/70'"
        >
          <span class="text-sm font-bold">{{ icon.charAt(0).toUpperCase() }}</span>
        </div>
        <span class="text-sm text-slate-300">{{ title }}</span>
      </div>

      <!-- Правая часть (Тумблер или Текст) -->
      <div class="flex items-center gap-2" @click.stop>
        <Toggle 
          v-if="hasToggle" 
          :model-value="toggleValue" 
          @update:model-value="emit('update:toggle', $event)" 
        />
        <span v-else class="text-xs text-white/30">{{ rightText }}</span>
      </div>
    </button>

    <!-- Выпадающее меню (Слот) -->
    <Transition name="submenu">
      <!-- Используем v-show, чтобы состояние внутренних компонентов (например, таймеров) не сбрасывалось при закрытии -->
      <div v-show="isExpanded" class="overflow-hidden">
        <div class="mx-1 mb-0.5 rounded-b-xl border border-t-0 border-white/[0.06] bg-white/[0.02]">
          <slot />
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.submenu-enter-active,
.submenu-leave-active {
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  max-height: 250px;
  opacity: 1;
}
.submenu-enter-from,
.submenu-leave-to {
  max-height: 0;
  opacity: 0;
  transform: translateY(-4px);
}
</style>