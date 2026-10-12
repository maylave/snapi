<script lang="ts" setup>
import { ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { storeToRefs } from 'pinia'
import { useContextMenuStore } from '@/stores/contexMenu'

const store = useContextMenuStore()
const { isOpen, menuItems, style, placement } = storeToRefs(store)
const menuEl = ref<HTMLElement | null>(null)

// Не даём меню выйти за границы окна
watch(isOpen, async (open) => {
  if (!open) return
  await nextTick()
  const el = menuEl.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const margin = 8
  let dx = 0
  let dy = 0
  if (rect.right > window.innerWidth - margin) dx = window.innerWidth - margin - rect.right
  if (rect.left < margin) dx = margin - rect.left
  if (rect.bottom > window.innerHeight - margin) dy = window.innerHeight - margin - rect.bottom
  if (rect.top < margin) dy = margin - rect.top
  if (dx || dy) store.moveBy(dx, dy)
})

function onOutsideMouseDown(e: MouseEvent) {
  if (!isOpen.value) return
  if (menuEl.value && !menuEl.value.contains(e.target as Node)) store.close()
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') store.close()
}

const close = () => store.close()

onMounted(() => {
  window.addEventListener('mousedown', onOutsideMouseDown)
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', close)
  window.addEventListener('blur', close)
})

onBeforeUnmount(() => {
  window.removeEventListener('mousedown', onOutsideMouseDown)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', close)
  window.removeEventListener('blur', close)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="ctx">
      <ul
        v-if="isOpen"
        ref="menuEl"
        class="ctx-menu fixed z-50 select-none"
        :class="placement === 'top' ? 'origin-bottom-left' : 'origin-top-left'"
        :style="style"
        @contextmenu.prevent
      >
        <template v-for="item in menuItems" :key="item.id">
          <li v-if="item.separator" class="ctx-separator" />
          <li
            v-else
            class="ctx-item"
            :class="[
              item.danger ? 'ctx-danger' : '',
              item.colorClass,
              item.disabled ? 'ctx-disabled' : ''
            ]"
            @click="store.runItem(item)"
          >
            <span v-if="item.icon" class="ctx-icon">{{ item.icon }}</span>
            <span class="flex-1 truncate">{{ item.label }}</span>
            <span v-if="item.shortcut" class="ctx-shortcut">{{ item.shortcut }}</span>
          </li>
        </template>
      </ul>
    </Transition>
  </Teleport>
</template>

<style scoped>
.ctx-menu {
  width: var(--menu-width);
  margin: 0;
  padding: var(--menu-padding);
  list-style: none;
  background: var(--menu-bg);
  color: var(--menu-text);
  font-size: 0.875rem;
  border: 1px solid var(--menu-border);
  border-radius: var(--menu-radius);
  box-shadow: var(--menu-shadow);
  backdrop-filter: blur(var(--menu-blur));
  -webkit-backdrop-filter: blur(var(--menu-blur));
}

.ctx-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: var(--menu-item-radius);
  cursor: pointer;
  transition: background-color 80ms ease;
}

.ctx-item:hover {
  background: var(--menu-hover);
}

.ctx-icon {
  width: 1.25rem;
  text-align: center;
}

.ctx-shortcut {
  font-size: 0.75rem;
  color: var(--menu-text-muted);
}

.ctx-danger {
  color: var(--menu-danger);
}

.ctx-disabled {
  opacity: 0.4;
  pointer-events: none;
}

.ctx-separator {
  height: 1px;
  margin: 0.25rem 0.5rem;
  background: var(--menu-border);
}

.ctx-enter-active,
.ctx-leave-active {
  transition:
    opacity var(--menu-anim) ease,
    transform var(--menu-anim) ease;
}
.ctx-enter-from,
.ctx-leave-to {
  opacity: 0;
  transform: scale(0.96);
}
</style>