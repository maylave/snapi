<!-- src/components/editor/EditorContextMenu.vue -->
<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  nextTick,
} from "vue";
import { CopyPlus, Trash2, Sparkles, Blocks } from "lucide-vue-next";
import { TOOLBAR_TABS, TOOLBAR_AI_ITEM } from "@/config/toolbar.config";
import { BLOCK_HIGHLIGHTS } from "./editor.blocks";
import type {
  EditorAction,
  ToolbarButtonItem,
  ToolbarSelectItem,
} from "@/types/toolbar.types";
import type { BlockHighlight } from "@/types/editor.types";

// 🌟 Подготовка для плагинов
// import { pluginRegistry } from "@/services/plugins/ComponentRegistry";

const props = defineProps<{
  isOpen: boolean;
  x: number;
  y: number;
  currentHighlight?: BlockHighlight;
  blockType?: string; // 🌟 НОВОЕ: Передаем тип блока ('text', 'code', 'checklist' и т.д.)
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "format", action: EditorAction, value?: unknown): void;
}>();

const menuRef = ref<HTMLElement | null>(null);
const pos = ref({ left: 0, top: 0 });

// --- КОНТЕКСТНАЯ ЛОГИКА ---
const isTextNode = computed(
  () => !props.blockType || props.blockType === "text",
);

const homeTab = computed(() => TOOLBAR_TABS.find((t) => t.id === "home"));

// Инструменты форматирования (доступны только для текста)
const inlineButtons = computed(() =>
  isTextNode.value
    ? (
        homeTab.value?.groups.find((g) => g.id === "inline")?.items ?? []
      ).filter((i): i is ToolbarButtonItem => i.type === "button")
    : [],
);

const alignButtons = computed(() =>
  isTextNode.value
    ? (homeTab.value?.groups.find((g) => g.id === "align")?.items ?? []).filter(
        (i): i is ToolbarButtonItem => i.type === "button",
      )
    : [],
);

const variantSelect = computed(() =>
  isTextNode.value
    ? homeTab.value?.groups
        .flatMap((g) => g.items)
        .find(
          (i): i is ToolbarSelectItem =>
            i.type === "select" && i.id === "variant",
        )
    : null,
);

// 🌟 ПЛАГИНЫ: Динамический список действий (заглушка для будущего)
const pluginActions = computed(() => {
  // return pluginRegistry.getAll('context-menu').filter(p => p.supports(props.blockType));
  return []; // Пока пусто, но UI готов
});

const trigger = (action: EditorAction | string, value?: unknown) => {
  // Для плагинных экшенов можно будет делать emit('plugin-action', action, value)
  emit("format", action as EditorAction, value);
  emit("close");
};

// Позиционирование меню, чтобы не вылезало за экран
watch(
  () => [props.isOpen, props.x, props.y],
  async ([open]) => {
    if (!open) return;
    pos.value = { left: props.x, top: props.y };
    await nextTick();
    const el = menuRef.value;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxLeft = window.innerWidth - rect.width - 12;
    const maxTop = window.innerHeight - rect.height - 12;
    pos.value = {
      left: Math.max(12, Math.min(props.x, maxLeft)),
      top: Math.max(12, Math.min(props.y, maxTop)),
    };
  },
);

const onOutside = (e: MouseEvent) => {
  if (
    props.isOpen &&
    menuRef.value &&
    !menuRef.value.contains(e.target as Node)
  ) {
    emit("close");
  }
};

onMounted(() => document.addEventListener("mousedown", onOutside));
onBeforeUnmount(() => document.removeEventListener("mousedown", onOutside));
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-all duration-150 ease-out"
      leave-active-class="transition-all duration-100 ease-in"
      enter-from-class="opacity-0 scale-95 translate-y-1"
      leave-to-class="opacity-0 scale-95 translate-y-1"
    >
      <div
        v-if="isOpen"
        ref="menuRef"
        :style="{ left: `${pos.left}px`, top: `${pos.top}px` }"
        class="fixed z-[100] w-64 rounded-2xl border border-white/5 bg-[#0f172a]/80 p-1.5 text-[13px] text-on-surface shadow-[0_8px_32px_rgba(0,0,0,0.4)] backdrop-blur-3xl select-none flex flex-col gap-1"
        @contextmenu.prevent
      >
        <!-- 1. ФОРМАТИРОВАНИЕ ТЕКСТА (Показываем только если это текст) -->
        <div
          v-if="
            isTextNode && (inlineButtons.length > 0 || alignButtons.length > 0)
          "
          class="flex items-center justify-between gap-1 rounded-xl bg-white/5 p-1 mb-1 shadow-inner"
        >
          <div class="flex items-center gap-0.5">
            <button
              v-for="btn in inlineButtons"
              :key="btn.id"
              type="button"
              :title="btn.label"
              class="flex size-7 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-white/10 hover:text-white"
              @click="trigger(btn.action, btn.value)"
            >
              <component :is="btn.icon" class="size-3.5" />
            </button>
          </div>
          <div class="h-3 w-px bg-white/10" />
          <div class="flex items-center gap-0.5">
            <button
              v-for="btn in alignButtons"
              :key="btn.id"
              type="button"
              :title="btn.label"
              class="flex size-7 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-white/10 hover:text-white"
              @click="trigger(btn.action, btn.value)"
            >
              <component :is="btn.icon" class="size-3.5" />
            </button>
          </div>
        </div>

        <!-- 2. СТИЛЬ ТЕКСТА (H1, H2, Цитата) - Компактный вид -->
        <div
          v-if="variantSelect"
          class="grid grid-cols-2 gap-0.5 px-1 pb-1 border-b border-white/5"
        >
          <button
            v-for="opt in variantSelect.options"
            :key="opt.value"
            type="button"
            class="rounded-lg px-2.5 py-1.5 text-left text-on-surface-variant transition-colors hover:bg-white/10 hover:text-white"
            @click="trigger('variant', opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>

        <!-- 3. ЦВЕТ БЛОКА (Для всех блоков) -->
        <div
          class="flex items-center justify-between px-2 py-2 border-b border-white/5"
        >
          <button
            v-for="hl in BLOCK_HIGHLIGHTS"
            :key="hl.value"
            type="button"
            :title="hl.label"
            class="size-[18px] rounded-full border transition-all duration-200 hover:scale-125"
            :class="[
              hl.dot,
              currentHighlight === hl.value
                ? 'border-white ring-2 ring-accent scale-110 shadow-[0_0_8px_rgba(255,255,255,0.3)]'
                : 'border-white/10 opacity-70 hover:opacity-100',
            ]"
            @click="trigger('highlight', hl.value)"
          />
        </div>

        <!-- 🌟 4. ПЛАГИНЫ (Динамические действия) -->
        <div
          v-if="pluginActions.length > 0"
          class="flex flex-col gap-0.5 px-1 py-1 border-b border-white/5"
        >
          <button
            v-for="action in pluginActions"
            :key="action.id"
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sky-300 transition-colors hover:bg-sky-500/15"
            @click="trigger(action.id)"
          >
            <!-- <component :is="action.icon" class="size-3.5" /> -->
            <Blocks class="size-3.5" />
            <span>{{ action.label }}</span>
          </button>
        </div>

        <!-- 5. ОСНОВНЫЕ ДЕЙСТВИЯ БЛОКА -->
        <div class="flex flex-col gap-0.5 px-1 pt-1">
          <button
            v-if="isTextNode"
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-accent transition-colors hover:bg-accent/15"
            @click="trigger(TOOLBAR_AI_ITEM.action)"
          >
            <Sparkles class="size-3.5" />
            <span>Улучшить текст</span>
          </button>

          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-on-surface-variant transition-colors hover:bg-white/10 hover:text-white"
            @click="trigger('duplicate_block')"
          >
            <CopyPlus class="size-3.5" />
            <span>Дублировать блок</span>
          </button>

          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-rose-400 transition-colors hover:bg-rose-500/15 hover:text-rose-300"
            @click="trigger('delete_block')"
          >
            <Trash2 class="size-3.5" />
            <span>Удалить блок</span>
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
