<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
// import { storeToRefs } from 'pinia' // Закомментировано
import { Puzzle, AlertCircle } from 'lucide-vue-next'

import PluginHeader from '@/components/plugins/PluginHeader.vue'
import PluginCard from '@/components/plugins/PluginCard.vue'
import PluginSettingsSidebar from '@/components/plugins/PluginSettingsSidebar.vue'
import { readPackage } from '@/services/plugins/scriptPackage'
import { catalog, importPackage, setPluginState } from '@/services/plugins/catalog'

const router = useRouter()

const serverPlugins = computed(() => catalog.value.map(plugin => ({ ...plugin, categoryId: 'utils' })))
const installedPlugins = computed(() => serverPlugins.value.filter(plugin => plugin.state !== 'available'))
const fileInput = ref<HTMLInputElement | null>(null)
const error = ref<string | null>(null)

const searchQuery = ref('')
const activeCategory = ref('all')
const activeTab = ref<'market' | 'installed'>('market')
const selectedPlugin = ref<any>(null)

const categories = [
  { id: 'all', label: 'Все плагины' },
  { id: 'visual', label: 'Темы и стиль' },
  { id: 'ai', label: 'Нейросети' },
  { id: 'utils', label: 'Утилиты' },
  { id: 'sync', label: 'Синхронизация' }
]

// Список плагинов в зависимости от выбранной вкладки (Серверный каталог или Установленные)
const currentList = computed(() => {
  if (activeTab.value === 'installed') {
    return installedPlugins.value
  }
  return serverPlugins.value
})

const filteredPlugins = computed(() => {
  return currentList.value.filter(plugin => {
    const matchCategory = activeCategory.value === 'all' || plugin.categoryId === activeCategory.value
    const query = searchQuery.value.toLowerCase()
    const matchSearch =
      (plugin.name || '').toLowerCase().includes(query) ||
      (plugin.desc || '').toLowerCase().includes(query) ||
      (plugin.author || '').toLowerCase().includes(query)
    return matchCategory && matchSearch
  })
})

function isInstalled(id: string) {
  return installedPlugins.value.some(plugin => plugin.id === id)
}

function isPluginActive(id: string) {
  return installedPlugins.value.some(plugin => plugin.id === id && plugin.state === 'active')
}

async function loadFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    if (file.size > 256 * 1024) throw new Error('Максимальный размер пакета 256 КБ')
    importPackage(await readPackage(file))
    activeTab.value = 'market'
    searchQuery.value = ''
    activeCategory.value = 'all'
    error.value = null
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить файл'
  } finally {
    input.value = ''
  }
}

function changeState(id: string, state: 'available' | 'active' | 'disabled') {
  try {
    setPluginState(id, state)
    error.value = null
    if (state === 'available') selectedPlugin.value = null
  } catch {
    error.value = 'Не удалось сохранить состояние плагина'
  }
}

function handleToggle(id: string, enabled: boolean) {
  changeState(id, enabled ? 'active' : 'disabled')
}
</script>

<template>
  <div class="relative h-screen w-full bg-[#0b0f19] text-white overflow-hidden font-sans">
    <!-- Фоновые мягкие неоновые сферы -->
    <div class="pointer-events-none absolute inset-0 overflow-hidden">
      <div class="absolute -top-32 -left-32 size-96 rounded-full bg-sky-500/10 blur-[120px]"></div>
      <div class="absolute -bottom-32 -right-32 size-96 rounded-full bg-purple-500/10 blur-[120px]"></div>
    </div>

    <div class="relative z-10 h-full w-full p-6 md:p-10 overflow-y-auto">
      <PluginHeader 
        v-model:search-query="searchQuery"
        v-model:active-category="activeCategory"
        v-model:active-tab="activeTab"
        :categories="categories"
        :installed-count="installedPlugins.length"
        :server-count="serverPlugins.length"
        @go-home="router.push('/home')"
        @open-upload="fileInput?.click()"
      />

      <!-- Ошибка загрузки -->
      <div v-if="error" class="flex items-center gap-3 p-4 mb-6 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
        <AlertCircle class="w-4 h-4 shrink-0" />
        <span>{{ error }}</span>
        <button 
          @click="error = null" 
          class="ml-auto underline font-medium hover:text-white cursor-pointer"
        >
          Закрыть
        </button>
      </div>

      <div v-if="filteredPlugins.length === 0" class="flex flex-col items-center justify-center py-24 text-center">
        <Puzzle class="w-12 h-12 text-slate-600 mb-3" />
        <h3 class="text-base font-semibold text-white mb-1">
          {{ activeTab === 'installed' ? 'Нет установленных плагинов' : 'Плагины не найдены' }}
        </h3>
        <p class="text-xs text-slate-400 max-w-sm mb-4">
          {{ activeTab === 'installed' 
            ? 'Перейдите во вкладку «Каталог», чтобы скачать темы и расширения на этот компьютер.' 
            : 'Попробуйте изменить поисковый запрос или загрузите файл плагина.' }}
        </p>
        <button
          v-if="activeTab === 'installed'"
          @click="activeTab = 'market'"
          class="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-medium transition-colors cursor-pointer"
        >
          Перейти в каталог
        </button>
      </div>

      <!-- Сетка карточек плагинов -->
      <TransitionGroup 
        v-else
        tag="div" 
        appear
        name="stagger-card"
        class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 pb-12"
      >
        <PluginCard 
          v-for="plugin in filteredPlugins" 
          :key="plugin.id"
          :plugin="plugin"
          :is-installed="isInstalled(plugin.id)"
          :is-active="isPluginActive(plugin.id)"
          @open-settings="selectedPlugin = $event"
          @install="changeState($event.id, 'active')"
          @uninstall="changeState($event, 'available')"
          @toggle="handleToggle(plugin.id, $event)" 
        />
      </TransitionGroup>
    </div>

    <!-- Сайдбар настроек выбранного плагина -->
    <PluginSettingsSidebar 
      :plugin="selectedPlugin"
      :is-active="selectedPlugin ? isPluginActive(selectedPlugin.id) : false"
      @close="selectedPlugin = null"
      @toggle="selectedPlugin ? handleToggle(selectedPlugin.id, $event) : null"
    />

    <input ref="fileInput" hidden type="file" accept=".json,.js,.mjs,.ts" @change="loadFile" />
  </div>
</template>

<style scoped>
.stagger-card-enter-active,
.stagger-card-leave-active {
  transition: all 0.3s ease;
}
.stagger-card-enter-from,
.stagger-card-leave-to {
  opacity: 0;
  transform: translateY(15px);
}
</style>