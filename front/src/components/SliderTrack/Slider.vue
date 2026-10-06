<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

// Новый интерфейс с messageId
interface HistoryItem {
  text: string
  messageId: number | string
}

interface HistoryGroup {
  label: string
  items: HistoryItem[]
}

const props = withDefaults(defineProps<{
  groups: HistoryGroup[]
}>(), {
  groups: () => []
})
const emit = defineEmits<{
  select: [messageId: number | string]
}>()

const isHovered = ref(false)
const isSearchFocused = ref(false)
const expandedGroups = ref<Set<number>>(new Set([0]))
const isScrolling = ref(false)
const scrollThumbTop = ref(0)
const scrollThumbHeight = ref(30)
const searchQuery = ref('')
let scrollTimeout: ReturnType<typeof setTimeout> | null = null

function handlePanelScroll(e: Event) {
  const el = e.target as HTMLElement
  const trackHeight = el.scrollHeight
  const visibleHeight = el.clientHeight

  scrollThumbHeight.value = Math.max((visibleHeight / trackHeight) * 100, 10)
  scrollThumbTop.value = (el.scrollTop / (trackHeight - visibleHeight)) * (100 - scrollThumbHeight.value)

  isScrolling.value = true
  if (scrollTimeout) clearTimeout(scrollTimeout)
  scrollTimeout = setTimeout(() => {
    isScrolling.value = false
  }, 1200)
}

function toggleGroup(index: number) {
  expandedGroups.value.has(index)
    ? expandedGroups.value.delete(index)
    : expandedGroups.value.add(index)
}

function handleSelect(messageId: number | string) {
  emit('select', messageId)
}

const flatItems = computed(() => {
  const groups = Array.isArray(props.groups) ? props.groups : []
  return groups.flatMap(g => g.items)
})

const orderedGroups = computed(() => {
  const groups = Array.isArray(props.groups) ? props.groups : []
  return groups.map((group, originalIndex) => ({ ...group, originalIndex })).reverse()
})


const displayGroups = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return orderedGroups.value

  return orderedGroups.value
    .map((group) => {
      const labelMatches = group.label.toLowerCase().includes(query)
      const matchedItems = group.items.filter((item) => item.text.toLowerCase().includes(query))
      return {
        ...group,
        items: labelMatches ? group.items : matchedItems,
      }
    })
    .filter((group) => group.items.length > 0 || group.label.toLowerCase().includes(query))
})

function isGroupExpanded(originalIndex: number) {
  if (searchQuery.value.trim()) return true
  return expandedGroups.value.has(originalIndex)
}

const MAX_COLLAPSED_STRIPS = 5
const collapsedItems = computed<HistoryItem[]>(() => {
  const total = flatItems.value.length
  if (total <= MAX_COLLAPSED_STRIPS) return flatItems.value

  const step = (total - 1) / (MAX_COLLAPSED_STRIPS - 1)
  const result: HistoryItem[] = []
  for (let i = 0; i < MAX_COLLAPSED_STRIPS; i++) {
    const value = flatItems.value[Math.round(i * step)]
    if (value !== undefined) result.push(value)
  }
  return result
})

const scrollContainer = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null

function setupObserver() {
  observer?.disconnect()
  if (!scrollContainer.value) return

  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const el = entry.target as HTMLElement
        if (entry.isIntersecting) {
          el.classList.add('is-revealed')
        } else {
          el.classList.remove('is-revealed')
        }
      })
    },
    {
      root: scrollContainer.value,
      threshold: 0.6,
    }
  )

  scrollContainer.value.querySelectorAll('.history-row').forEach((el) => observer!.observe(el))
}

watch(
  () => [props.groups, expandedGroups.value.size, isHovered.value, searchQuery.value],
  async () => {
    if (!isHovered.value) return
    await nextTick()
    setupObserver()
  },
  { immediate: true }
)

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div
    class="absolute right-4 top-1/2 -translate-y-1/2 z-30 flex items-stretch gap-3"
    @mouseenter="isHovered = true"
    @mouseleave="isHovered = false"
  >
    <!-- БЛОК ПАНЕЛИ (v-if) -->
    <div v-if="isHovered" key="panel-wrapper" class="panel-enter-active">
       <div class="absolute w-full h-full blur-xl z-20 rounded-2xl rounded-l-[35px] bg-sky-500/20">
         
      </div>
      <div
        class="relative bg-white/2 backdrop-blur-2xl border border-white/10 rounded-2xl rounded-l-[35px] shadow-2xl w-[260px] z-30 "
      >
     
      

        <!-- ПОИСК -->
        <div
          class="search-wrapper relative px-3 pt-2 pb-0 overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
          :class="{ 'is-expanded': isSearchFocused || searchQuery }"
        >
          <div class="relative h-8 flex items-center">
            <svg
              class="absolute left-0 w-4 h-4 text-sky-100/60 transition-all duration-500 pointer-events-none"
              :class="isSearchFocused || searchQuery ? 'opacity-100 translate-x-0 scale-100' : 'opacity-50 -translate-x-1 scale-90'"
              viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            >
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>

            <input
              v-model="searchQuery"
              type="text"
              placeholder="Поиск..."
              class="w-full bg-transparent text-white text-sm outline-none border-b border-white/20 focus:border-sky-400/70 transition-colors duration-300 pl-6 pr-2 pb-0.5 placeholder:text-white/30"
              :class="{ 'placeholder:opacity-0': !isSearchFocused && !searchQuery }"
              @focus="isSearchFocused = true"
              @blur="isSearchFocused = false"
            />
          </div>
        </div>

        <!-- Список истории -->
        <div
          ref="scrollContainer"
          class="max-h-[176px] overflow-y-auto overflow-x-hidden p-3 history-scroll"
          @scroll="handlePanelScroll"
        >
          <div
            v-for="group in displayGroups"
            :id="`history-group-${group.originalIndex}`"
            :key="group.originalIndex"
            class="mb-1"
          >
            <button
              @click="toggleGroup(group.originalIndex)"
              class="history-row w-full flex items-center justify-between text-white/90 text-sm font-medium py-2 px-2 rounded-lg hover:bg-white/5 hover:text-sky-400 transition-colors duration-200"
            >
              <span>{{ group.label }}</span>
              <span class="relative inline-block w-4 h-3 shrink-0">
                <span
                  class="absolute right-0 top-[5px] w-3 h-[2px] bg-white/70 rounded-full transition-all duration-300 ease-out"
                  :class="isGroupExpanded(group.originalIndex) ? '-translate-x-1.5 bg-sky-400' : ''"
                ></span>
              </span>
            </button>

            <div v-if="isGroupExpanded(group.originalIndex)" class="flex flex-col gap-0.5 pl-2 pb-1">
              <div
                v-for="(item, iIndex) in group.items"
                :key="iIndex"
                class="history-row truncate text-sm text-white/60 hover:text-white hover:bg-white/5 rounded-md px-1 cursor-pointer py-1"
                @click="handleSelect(item.messageId)"
              >
                {{ item.text }}
              </div>
            </div>
          </div>

          <div v-if="displayGroups.length === 0" class="text-center text-sm text-white/30 py-4">
            Ничего не найдено
          </div>
        </div>

        <!-- Скроллбар -->
        <div class="absolute top-2 bottom-2 right-1.5 w-[3px] pointer-events-none">
          <div
            class="absolute w-full rounded-full bg-sky-400/70 drum-thumb"
            :class="isScrolling ? 'is-visible' : ''"
            :style="{ top: scrollThumbTop + '%', height: scrollThumbHeight + '%' }"
          ></div>
        </div>
      </div>
    </div>

    <!-- БЛОК ПОЛОСОК (v-else) -->
    <div
      v-else
      key="strips-wrapper"
      class="w-2 h-[180px] flex flex-col justify-between py-2 shrink-0"
    >
      <div
        v-for="(item, index) in collapsedItems"
        :key="index"
        class="w-full h-[2px] bg-white/50 rounded-full mx-auto shrink-0 transition-all duration-300 hover:bg-sky-400 hover:h-[4px] cursor-pointer"
        @click="handleSelect(item.messageId)"
      ></div>
    </div>
  </div>
</template>

<style scoped>
.history-scroll::-webkit-scrollbar { width: 0; height: 0; }
.history-scroll { scrollbar-width: none; }

.panel-enter-active {
  animation: panel-slide-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
}

@keyframes panel-slide-in {
  from {
    opacity: 0;
    transform: translateX(20px) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translateX(0) scale(1);
  }
}

.search-wrapper {
  margin-bottom: -24px; 
  opacity: 0.6;
  transition: margin-bottom 0.5s cubic-bezier(0.34, 1.56, 0.64, 1),
              opacity 0.4s ease;
}

.search-wrapper.is-expanded {
  margin-bottom: 0;
  opacity: 1;
}

.history-row {
  opacity: 0;
  transform: translateX(15px);
  transition: opacity 0.5s cubic-bezier(0.2, 0.8, 0.2, 1),
              transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1),
              color 0.2s ease, background-color 0.2s ease;
  will-change: opacity, transform;
}
.history-row.is-revealed {
  opacity: 1;
  transform: translateX(0);
}

.drum-thumb {
  opacity: 0;
  transform: translateX(10px);
  transition: opacity 0.3s ease, transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.drum-thumb.is-visible {
  opacity: 1;
  transform: translateX(0);
}
</style>