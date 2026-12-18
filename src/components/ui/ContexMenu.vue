<!-- src/components/ui/ContextMenu.vue -->
<script lang="ts" setup>
import {
  ref,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount,
  computed,
} from "vue";
import { storeToRefs } from "pinia";
import { useSettingsStore } from "@/stores/settings";
import { contextMenuStyle } from "@/config/Settings/appearance/more";
import { useContextMenuStore } from "@/stores/contexMenu";

const store = useContextMenuStore();
const { isOpen, menuItems, style, placement, currentVariant } =
  storeToRefs(store);
const menuEl = ref<HTMLElement | null>(null);
const settings = useSettingsStore();
const modern = computed(() => settings.get(contextMenuStyle) !== "classic");
let previousFocus: HTMLElement | null = null;

// ФИЛЬТРАЦИЯ: Показываем только подходящие пункты
const visibleItems = computed(() => {
  const v = currentVariant.value;
  const items = menuItems.value.filter((item) => {
    // Сепараторы всегда показываем, если они не скрыты явно
    if (item.separator) return true;

    // Если у пункта нет variant, он виден везде
    if (!item.variant) return true;

    // Иначе проверяем совпадение
    return item.variant === v;
  });
  if (!modern.value) return items;
  const quick = items.filter(item => item.quickLabel && !item.separator);
  if (!quick.length) return items;
  return [...quick, { id: "snapi-quick-actions-divider", separator: true },
    ...items.filter(item => !item.quickLabel || item.separator)];

});

function fitToViewport() {
  const menu = menuEl.value;
  if (!isOpen.value || !menu) return;
  const margin = 8;
  const x = store.posX;
  const y = placement.value === "top" ? store.posY - menu.offsetHeight : store.posY;
  const fitX = Math.max(margin, Math.min(x, window.innerWidth - menu.offsetWidth - margin));
  const fitY = Math.max(margin, Math.min(y, window.innerHeight - menu.offsetHeight - margin));
  if (fitX !== x || fitY !== y) store.moveBy(fitX - x, fitY - y);
}

watch([isOpen, menuItems, modern], async ([open], [wasOpen]) => {
  if (!open) return;
  if (!wasOpen) previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  await nextTick();
  fitToViewport();
  menuEl.value?.focus({ preventScroll: true });
});

function onOutsidePointerDown(event: PointerEvent) {
  if (isOpen.value && menuEl.value && !menuEl.value.contains(event.target as Node)) store.close();
}

function onKeydown(event: KeyboardEvent) {
  if (!isOpen.value || !menuEl.value) return;
  if (event.key === "Escape" || event.key === "Tab") {
    store.close();
    if (event.key === "Escape") event.preventDefault();
    previousFocus?.focus({ preventScroll: true });
    return;
  }
  const items = [...menuEl.value.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
  if (!items.length) return;
  const index = items.indexOf(document.activeElement as HTMLButtonElement);
  let next: number;
  switch (event.key) {
    case "ArrowDown": next = (index + 1) % items.length; break;
    case "ArrowUp": next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length; break;
    case "Home": next = 0; break;
    case "End": next = items.length - 1; break;
    default: return;
  }
  event.preventDefault();
  items[next]?.focus();
}

onMounted(() => {
  window.addEventListener("pointerdown", onOutsidePointerDown);
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("resize", fitToViewport);
});
onBeforeUnmount(() => {
  window.removeEventListener("pointerdown", onOutsidePointerDown);
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("resize", fitToViewport);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="ctx">
      <ul
        v-if="isOpen"
        ref="menuEl"
        role="menu"
        tabindex="-1"
        aria-label="Действия"
        class="ctx-menu fixed z-50 select-none"
        :class="[
          placement === 'top' ? 'origin-bottom-left' : 'origin-top-left',
          currentVariant === 'compact' ? 'ctx-menu--compact' : '',
          modern ? 'ctx-menu--modern' : '',
          modern && visibleItems.some(item => item.quickLabel) ? 'ctx-menu--quick' : '',
        ]"
        :style="style"
        @contextmenu.prevent
      >
        <template v-for="(item, index) in visibleItems" :key="item.id">
          <li v-if="item.separator" class="ctx-separator" role="separator" />
          <li v-else role="none"
            :class="{ 'ctx-quick': modern && item.quickLabel, 'ctx-danger-start': modern && item.danger && index > 0 && !visibleItems[index - 1]?.danger && !visibleItems[index - 1]?.separator }">
          <button type="button" role="menuitem" tabindex="-1" class="ctx-item" :disabled="item.disabled"
            :aria-label="item.label" :title="modern && item.quickLabel ? item.label : undefined"
            :class="[
              item.danger ? 'ctx-danger' : '',
              item.colorClass,
              item.disabled ? 'ctx-disabled' : '',
            ]"
            @click="store.runItem(item)"
          >
            <span v-if="item.icon || modern" class="ctx-icon" aria-hidden="true">
              <!-- Поддержка и эмодзи, и Lucide-иконок -->
              <component
                :is="item.icon"
                v-if="item.icon && typeof item.icon !== 'string'"
                class="w-4 h-4"
              />
              <span v-else>{{ item.icon }}</span>
            </span>

            <span class="ctx-label">{{ modern && item.quickLabel ? item.quickLabel : item.label }}</span>

            <!-- В компактном режиме шорткаты можно скрывать для экономии места -->
            <span
              v-if="item.shortcut && currentVariant !== 'compact'"
              class="ctx-shortcut"
            >
              {{ item.shortcut }}
            </span>
          </button>
          </li>
        </template>
      </ul>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* Базовые стили */
.ctx-menu {
  width: var(--menu-width, 220px);
  margin: 0;
  padding: var(--menu-padding, 6px);
  list-style: none;
  background: var(--menu-bg);
  color: var(--menu-text);
  font-size: 0.875rem;
  border: 1px solid var(--menu-border);
  border-radius: var(--menu-radius);
  box-shadow: var(--menu-shadow);
  backdrop-filter: blur(var(--menu-blur));
  min-width: 0;
  max-width: calc(100vw - 16px);
  max-height: calc(100dvh - 16px);
  overflow: auto;
  overscroll-behavior: contain;
  outline: none;
}

/* КОМПАКТНЫЙ РЕЖИМ */
.ctx-menu--compact {
  width: auto;
  min-width: 160px;
  max-width: min(200px, calc(100vw - 16px));
  padding: 4px;
}

.ctx-menu--compact .ctx-item {
  padding: 0.4rem 0.6rem;
  gap: 0.5rem;
  font-size: 0.8rem;
}

/* Обычные стили пунктов */
.ctx-item {
  display: flex;
  width: 100%;
  text-align: start;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: var(--menu-item-radius);
  cursor: pointer;
  transition: background-color 80ms ease;
}

.ctx-item:is(:hover, :focus-visible):not(.ctx-disabled) {
  background: var(--menu-hover);
}

.ctx-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ctx-icon {
  flex-shrink: 0;
  width: 1.25rem;
  text-align: center;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ctx-shortcut {
  font-size: 0.75rem;
  color: var(--menu-text-muted);
  opacity: 0.7;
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

.ctx-menu--modern {
  width: max-content;
  min-width: min(var(--menu-width, 220px), calc(100vw - 16px));
  max-width: min(22rem, calc(100vw - 16px));
  padding: 5px;
  background: linear-gradient(155deg, color-mix(in srgb, var(--color-accent) 9%, transparent), transparent 55%),
    color-mix(in srgb, var(--menu-bg) 92%, var(--color-surface-container));
}
.ctx-menu--modern .ctx-item {
  min-height: 36px;
  gap: .55rem;
  padding-inline: .62rem;
}
.ctx-menu--modern .ctx-label {
  white-space: normal;
  overflow-wrap: anywhere;
}
.ctx-menu--modern .ctx-shortcut { white-space: nowrap; }
.ctx-menu--modern .ctx-item:focus-visible { outline: 1px solid var(--color-accent); outline-offset: -1px; }
.ctx-menu--quick {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 3px;
  min-width: min(max(var(--menu-width, 220px), 250px), calc(100vw - 16px));
}
.ctx-menu--quick > :not(.ctx-quick) { grid-column: 1 / -1; }
.ctx-menu--quick .ctx-quick {
  border-radius: var(--menu-item-radius);
  background: color-mix(in srgb, var(--menu-hover) 55%, transparent);
}
.ctx-menu--quick .ctx-quick button {
  flex-direction: column;
  justify-content: center;
  min-height: 52px;
  padding: .3rem .2rem;
  gap: .2rem;
  text-align: center;
}
.ctx-quick .ctx-icon { color: var(--color-accent); }
.ctx-quick .ctx-label { flex: 0 1 auto; font-size: .73rem; }
.ctx-danger-start { margin-top: .25rem; padding-top: .25rem; border-top: 1px solid var(--menu-border); }
@media (pointer: coarse) {
  .ctx-menu--modern .ctx-item { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .ctx-menu.ctx-enter-active, .ctx-menu.ctx-leave-active { transition: none; }
}

/* Анимации */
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
