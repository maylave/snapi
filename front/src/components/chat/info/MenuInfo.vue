<script lang="ts" setup>
import { } from '@/stores/chatBackground.ts'
import getAvatarColor from '@/utils/avatarColor.ts'
import { ref } from 'vue'
import MenuTabDevices from './MenuTabDevices.vue'
import MenuTabMedia from './MenuTabMedia.vue'
import MenuTabSettings from './MenuTabSettings.vue'
import TabDown from './TabDown.vue'
const emit = defineEmits<{ close: [reason?: string] }>()
const props = withDefaults(
  defineProps<{ 
    collapsed?: boolean
    title?: string
    chatId: string 
  }>(), 
  { 
    collapsed: false, 
    title: 'Чат', 
    chatId: '' 
  }
)

type TabView = 'media' | 'settings' | 'devices'
const activeTab = ref<TabView>('media')

</script>

<template>
  <aside
    class="absolute right-0 top-0 bottom-0 z-20 rounded-2xl flex flex-col overflow-hidden liquid-glass h-full no-hover border-l transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
    :class="collapsed ? 'w-0 opacity-0 pointer-events-none' : 'w-80 opacity-100'"
  >
    <div class="absolute z-30 right-6 top-4">
      <button @click="emit('close')" aria-label="Закрыть панель" class="p-1.5 rounded-lg text-white/30 hover:text-white hover:bg-white/10 transition-all duration-200">
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
      </button>
    </div>

    <div class="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
      <!-- Заголовок и Аватар -->
      <div class="relative w-full h-48 mb-4 overflow-hidden rounded-2xl rounded-b-none">
        <div class="absolute inset-0 flex items-center justify-center text-5xl font-bold text-white/20" :class="`bg-gradient-to-br ${getAvatarColor(props.title)}`">
          {{ props.title.charAt(0) }}
        </div>
        <div class="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/70 via-black/40 to-transparent backdrop-blur-xl" />
        <div class="absolute inset-x-0 bottom-0 px-5 pb-4 z-10">
        <h2 class="text-lg font-semibold text-white truncate">{{ props.title }}</h2>
        </div>
      </div>  

      <div class="h-px bg-white/[0.06] mx-5" />

      <!-- Динамические вкладки -->
      <div class="px-5 py-4 min-h-[200px]">
        <Transition name="tab-fade" mode="out-in">
          <MenuTabMedia v-if="activeTab === 'media'"  key="media" :chat-id="props.chatId"/>
          <MenuTabSettings v-else-if="activeTab === 'settings'" key="settings" />
          <MenuTabDevices v-else key="devices" />
        </Transition>
      </div>
      <div class="h-4 shrink-0" />
    </div>

    <!-- Компонент TabDown управляет activeTab (нужно будет прокинуть v-model или emits, если он не делает это напрямую) -->
    <TabDown v-model:activeTab="activeTab" />
    <div class="absolute bottom-0 left-0 right-0 h-6 bg-gradient-to-t from-black/20 to-transparent pointer-events-none" />
  </aside>
</template>

<style scoped>
/* Сохраните классы анимаций .tab-fade, .vertical, .slide-left и т.д., 
   распределив их по дочерним компонентам, где они используются. */
.tab-fade-enter-active,
.tab-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.tab-fade-enter-from { opacity: 0; transform: translateY(6px); }
.tab-fade-leave-to   { opacity: 0; transform: translateY(-6px); }
</style>