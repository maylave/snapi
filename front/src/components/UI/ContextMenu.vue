<script lang="ts" setup>
import { ref, onMounted, onUnmounted, nextTick, watch, type Component } from 'vue' // ✅ Добавлен import watch

const props = defineProps<{
  visible: boolean
  x: number
  y: number
  items: Array<{ label: string; icon?: Component; onClick: () => void; danger?: boolean }>
}>()

const emit = defineEmits<{ close: [] }>()

const menuRef = ref<HTMLElement | null>(null)
const position = ref({ x: props.x, y: props.y })

const handleClickOutside = (e: MouseEvent) => {
  if (props.visible && menuRef.value && !menuRef.value.contains(e.target as Node)) {
    emit('close')
  }
}

// ✅ Вынес логику клика в отдельную функцию
const handleItemClick = (onClick: () => void) => {
  onClick()
  emit('close')
}

const adjustPosition = async () => {
  if (!props.visible) return

  await nextTick()

  const rect = menuRef.value?.getBoundingClientRect()
  if (!rect) return

  let newX = props.x
  let newY = props.y

  if (newX + rect.width > window.innerWidth) {
    newX = window.innerWidth - rect.width - 10
  }

  if (newY + rect.height > window.innerHeight) {
    newY = window.innerHeight - rect.height - 10
  }

  if (newX < 10) newX = 10
  if (newY < 10) newY = 10

  position.value = { x: newX, y: newY }
}

watch(
  () => props.visible,
  (isVisible) => {
    if (isVisible) {
      adjustPosition()
    }
  },
)

onMounted(() => {
  document.addEventListener('mousedown', handleClickOutside)
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleClickOutside)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="glass-menu">
      <div
        v-if="visible"
        ref="menuRef"
        class="fixed z-50 min-w-38 rounded-2xl border border-white/10 bg-surface/12 shadow-2xl backdrop-blur-xl saturate-180 py-2"
        :style="{
          left: `${position.x}px`,
          top: `${position.y}px`,
        }"
      >
        <!-- ✅ ИСПРАВЛЕНИЕ: используем функцию вместо многострочного выражения -->
        <button
          v-for="(item, index) in items"
          :key="index"
          @click="handleItemClick(item.onClick)"
          class="group flex w-full rounded-sm items-center gap-3 px-3 py-2.5 text-left text-sm font-medium transition-all duration-200 hover:bg-white/10 active:scale-[0.98] text-white pl-5"
        >
          <component
            v-if="item.icon"
            :is="item.icon"
            class="h-4 w-4 opacity-70 group-hover:opacity-100 transition-opacity"
          />
          <span>{{ item.label }}</span>
        </button>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.glass-menu-enter-active,
.glass-menu-leave-active {
  transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.glass-menu-enter-from,
.glass-menu-leave-to {
  opacity: 0;
  transform: scale(0.9) translateY(-5px);
}
</style>
