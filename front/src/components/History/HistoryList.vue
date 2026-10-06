<script lang="ts" setup>
import { ref, computed } from 'vue'
import HistoryItem from './HistoryItem.vue'
import type { HistoryItem as HistoryItemType } from '@/types/history'

const props = defineProps<{
  items: HistoryItemType[]
  loading?: boolean
}>()

const emit = defineEmits<{
  select: [item: HistoryItemType]
}>()

const collapsedSections = ref<Set<string>>(new Set())
const searchQuery = ref('')
const selectedTypes = ref<string[]>([])
const showFilters = ref(false)

// Обновленные типы с SVG иконками (встроены как компоненты для простоты)
const availableTypes = [
  {
    key: 'text',
    label: 'Текст',
    icon: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>`,
  },
  {
    key: 'color',
    label: 'Цвета',
    icon: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" /></svg>`,
  },
  {
    key: 'code',
    label: 'Код',
    icon: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" /></svg>`,
  },
  {
    key: 'image',
    label: 'Фото',
    icon: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>`,
  },
]

const formatDate = (date: Date): string => {
  const now = new Date()
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)

  const todayStr = now.toDateString()
  const yesterdayStr = yesterday.toDateString()
  const itemDateStr = date.toDateString()

  if (itemDateStr === todayStr) return 'Сегодня'
  else if (itemDateStr === yesterdayStr) return 'Вчера'
  else {
    return date.toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    })
  }
}

const getDateKey = (date: Date): string => {
  return date.toISOString().split('T')[0]
}

const filteredItems = computed(() => {
  let result = [...props.items]

  if (searchQuery.value.trim()) {
    const query = searchQuery.value.toLowerCase().trim()
    result = result.filter(
      (item) =>
        item.title.toLowerCase().includes(query) ||
        (item.description && item.description.toLowerCase().includes(query)),
    )
  }

  if (selectedTypes.value.length > 0) {
    result = result.filter((item) => selectedTypes.value.includes(item.type))
  }

  result.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
  return result
})

const groupedItems = computed(() => {
  const groups: Map<string, { date: Date; label: string; items: HistoryItemType[] }> = new Map()

  filteredItems.value.forEach((item) => {
    const dateKey = getDateKey(item.timestamp)
    const date = item.timestamp

    if (!groups.has(dateKey)) {
      groups.set(dateKey, {
        date,
        label: formatDate(date),
        items: [],
      })
    }

    groups.get(dateKey)!.items.push(item)
  })

  return Array.from(groups.values()).sort((a, b) => b.date.getTime() - a.date.getTime())
})

const toggleSection = (dateKey: string) => {
  if (collapsedSections.value.has(dateKey)) {
    collapsedSections.value.delete(dateKey)
  } else {
    collapsedSections.value.add(dateKey)
  }
}

const collapseAll = () => {
  groupedItems.value.forEach((group) => {
    collapsedSections.value.add(getDateKey(group.date))
  })
}

const expandAll = () => {
  collapsedSections.value.clear()
}

const toggleTypeFilter = (typeKey: string) => {
  const index = selectedTypes.value.indexOf(typeKey)
  if (index > -1) {
    selectedTypes.value.splice(index, 1)
  } else {
    selectedTypes.value.push(typeKey)
  }
}

const clearFilters = () => {
  searchQuery.value = ''
  selectedTypes.value = []
}

const isSectionCollapsed = (dateKey: string) => {
  return collapsedSections.value.has(dateKey)
}

const handleSelect = (item: HistoryItemType) => {
  emit('select', item)
}
</script>

<template>
  <div class="w-full h-full flex flex-col p-4">
    <!-- Заголовок с поиском -->
    <div class="mb-4 space-y-3">
      <div class="flex items-center justify-between px-1">
        <h3 class="text-sky-50 font-bold text-sm tracking-wide uppercase opacity-90">История</h3>
        <div class="flex items-center gap-2">
          <button
            @click="showFilters = !showFilters"
            class="p-2 text-sky-300/70 hover:text-sky-100 hover:bg-white/5 rounded-lg transition-all duration-300 active:scale-95"
            :class="{
              'bg-sky-500/20 text-sky-200 shadow-[0_0_15px_rgba(56,189,248,0.15)]': showFilters,
            }"
            aria-label="Фильтры"
            title="Фильтры"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
              />
            </svg>
          </button>
          <button
            @click="showFilters = !showFilters"
            class="p-2 text-sky-300/70 hover:text-sky-100 hover:bg-white/5 rounded-lg transition-all duration-300 active:scale-95"
            aria-label="Поиск"
            title="Поиск"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </button>
        </div>
      </div>

      <!-- Панель фильтров с анимацией -->
      <Transition name="slide-fade">
        <div
          v-if="showFilters"
          class="liquid-glass p-4 rounded-xl space-y-4 animate-in fade-in slide-in-from-top-2 duration-300"
        >
          <div class="relative group">
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Поиск по истории..."
              class="w-full px-4 py-2.5 pl-10 text-sm bg-black/20 border border-white/10 rounded-lg text-sky-50 placeholder-sky-300/30 focus:outline-none focus:border-sky-500/50 focus:bg-black/30 transition-all duration-300 shadow-inner"
            />
            <svg
              class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-sky-300/50 group-focus-within:text-sky-400 transition-colors"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>

          <div v-if="availableTypes.length > 0">
            <div class="text-xs font-medium text-sky-300/60 mb-2.5 ml-1">Типы файлов</div>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="type in availableTypes"
                :key="type.key"
                @click="toggleTypeFilter(type.key)"
                class="px-3 py-1.5 text-xs font-medium rounded-lg border transition-all duration-300 flex items-center gap-2 hover:-translate-y-0.5 hover:shadow-lg"
                :class="
                  selectedTypes.includes(type.key)
                    ? 'liquid-glass border-sky-500/50 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.2)]'
                    : 'bg-surface/40 border-white/5 text-sky-300/70 hover:border-sky-500/30 hover:text-sky-200 hover:bg-white/5'
                "
              >
                <!-- Рендеринг SVG иконки через v-html -->
                <span v-html="type.icon" class="opacity-80"></span>
                <span>{{ type.label }}</span>
              </button>
            </div>
          </div>

          <div class="flex items-center justify-between pt-3 border-t border-white/10">
            <button
              @click="clearFilters"
              class="text-xs text-sky-300/60 hover:text-sky-200 transition-colors px-2 py-1 rounded hover:bg-white/5"
            >
              Сбросить
            </button>
            <div class="flex gap-2">
              <button
                @click="expandAll"
                class="px-3 py-1 text-xs text-sky-300/70 hover:text-sky-100 hover:bg-sky-500/10 rounded-md transition-colors"
              >
                Развернуть
              </button>
              <button
                @click="collapseAll"
                class="px-3 py-1 text-xs text-sky-300/70 hover:text-sky-100 hover:bg-sky-500/10 rounded-md transition-colors"
              >
                Свернуть
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </div>

    <!-- Контейнер списка -->
    <div class="flex-1 overflow-y-auto custom-scrollbar space-y-3 pr-1 pb-2">
      <Transition name="fade">
        <div
          v-if="filteredItems.length === 0"
          class="flex flex-col items-center justify-center h-64 text-sky-300/40"
        >
          <div class="p-4 rounded-full bg-white/5 mb-3">
            <svg class="w-8 h-8 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="1.5"
                d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <p class="text-sm font-medium">Ничего не найдено</p>
          <p class="text-xs mt-1 opacity-60">Попробуйте изменить фильтры</p>
        </div>
      </Transition>

      <TransitionGroup name="list" tag="div" class="space-y-3">
        <div
          v-for="group in groupedItems"
          :key="getDateKey(group.date)"
          class="rounded-xl overflow-hidden transition-all duration-300 hover:shadow-lg hover:shadow-black/20"
        >
          <!-- Заголовок группы с Liquid Glass -->
          <button
            @click="toggleSection(getDateKey(group.date))"
            class="w-full liquid-glass flex items-center justify-between px-4 py-3 group relative overflow-hidden"
          >
            <!-- Блик при наведении -->
            <div
              class="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000 ease-in-out pointer-events-none"
            ></div>

            <div class="flex items-center gap-3 z-10">
              <div class="p-1.5 rounded-lg bg-sky-500/10 text-sky-400">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
              </div>
              <span class="text-xs font-bold uppercase tracking-wider text-sky-100/90">
                {{ group.label }}
              </span>
              <span
                class="px-2 py-0.5 text-[10px] font-bold bg-black/30 text-sky-300 rounded-full border border-white/5"
              >
                {{ group.items.length }}
              </span>
            </div>
            <svg
              class="w-4 h-4 text-sky-300/50 transition-transform duration-300 z-10"
              :class="{ 'rotate-180 text-sky-400': !isSectionCollapsed(getDateKey(group.date)) }"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>

          <!-- Элементы секции -->
          <div
            v-show="!isSectionCollapsed(getDateKey(group.date))"
            class="bg-surface-container/20 backdrop-blur-sm divide-y divide-white/5 border-l border-r border-b border-white/5 rounded-b-xl overflow-hidden"
          >
            <TransitionGroup name="list-item">
              <HistoryItem
                v-for="item in group.items"
                :key="item.id"
                :item="item"
                @select="handleSelect"
              />
            </TransitionGroup>
          </div>
        </div>
      </TransitionGroup>
    </div>
  </div>
</template>

<style scoped>
/* Анимации Vue Transition */
.slide-fade-enter-active,
.slide-fade-leave-active {
  transition: all 0.3s ease;
}
.slide-fade-enter-from,
.slide-fade-leave-to {
  transform: translateY(-10px);
  opacity: 0;
}

.list-move,
.list-enter-active,
.list-leave-active {
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
.list-enter-from {
  opacity: 0;
  transform: translateY(20px);
}
.list-leave-to {
  opacity: 0;
  transform: translateX(-20px);
  position: absolute; /* Важно для выхода */
}
.list-leave-active {
  position: absolute;
}

/* Кастомный скроллбар */

/* Liquid Glass Class (дублируем из главного файла или импортируем) */
.liquid-glass {
  background: linear-gradient(
    135deg,
    rgba(39, 54, 71, 0.6) 0%,
    rgba(39, 54, 71, 0.3) 50%,
    rgba(39, 54, 71, 0.5) 100%
  );
  backdrop-filter: blur(24px) saturate(150%);
  -webkit-backdrop-filter: blur(24px) saturate(150%);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.08),
    inset 0 -1px 2px rgba(0, 0, 0, 0.15),
    0 4px 12px rgba(0, 0, 0, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.08);
}
</style>
