<!-- src/components/editor/toolbar/EditorToolbar.vue -->
<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { ChevronUp, Palette } from "lucide-vue-next";
import UiDropdown from "@/components/ui/UiDropdown.vue";
import UiIconButton from "@/components/ui/UiIconButton.vue";
import { TOOLBAR_TABS, TOOLBAR_AI_ITEM } from "@/config/toolbar.config";
import { BLOCK_HIGHLIGHTS } from "../editor.blocks";

// 🌟 В будущем здесь мы импортируем реестр для подтягивания инструментов плагинов
// import { pluginRegistry } from "@/services/plugins/ComponentRegistry";

import type {
  EditorAction,
  ToolbarButtonItem,
  ToolbarSelectItem,
} from "@/types/toolbar.types";
import type { BlockHighlight, EditorTheme } from "@/types/editor.types";

defineProps<{
  currentTheme: EditorTheme;
  currentHighlight?: BlockHighlight;
}>();

const emit = defineEmits<{
  (e: "format", action: EditorAction, value?: unknown): void;
  (e: "collapse"): void;
}>();

// 🌟 ПОДГОТОВКА К ПЛАГИНАМ: Единая точка сбора всех вкладок (ядро + плагины)
const allTabs = computed(() => {
  const baseTabs = [...TOOLBAR_TABS];

  // В будущем плагины смогут добавлять свои вкладки и инструменты так:
  // const pluginTabs = pluginRegistry.getAll('editor-tabs').map(p => p.options);
  // return [...baseTabs, ...pluginTabs];

  return baseTabs;
});

const activeTabId = ref(allTabs.value[0]?.id);
const activeTab = computed(
  () =>
    allTabs.value.find((t) => t.id === activeTabId.value) ?? allTabs.value[0],
);

const selectState = reactive<Record<string, string | number>>(
  Object.fromEntries(
    allTabs.value
      .flatMap((t) => t.groups.flatMap((g) => g.items))
      .filter((i): i is ToolbarSelectItem => i.type === "select")
      .map((i) => [i.id, i.defaultValue]),
  ),
);

const triggerFormat = (action: EditorAction, value?: unknown) => {
  emit("format", action, value);
};

const onSelect = (item: ToolbarSelectItem, value: string | number) => {
  selectState[item.id] = value;
  triggerFormat(item.action, value);
};

const titleOf = (item: ToolbarButtonItem) =>
  item.shortcut ? `${item.label} (${item.shortcut})` : item.label;
</script>

<template>
  <div
    class="relative z-20 flex flex-col border-b border-(--toolbar-border) bg-(--toolbar-bg) backdrop-blur-2xl transition-all shadow-sm rounded-t-(--editor-sheet-radius)"
  >
    <!-- Верхний ряд: Вкладки -->
    <div
      role="tablist"
      class="flex items-center gap-1.5 px-4 pt-3 pb-1.5 overflow-x-auto no-scrollbar"
    >
      <button
        v-for="tab in allTabs"
        :key="tab.id"
        type="button"
        role="tab"
        :aria-selected="tab.id === activeTabId"
        class="relative cursor-pointer px-3 py-1.5 text-sm font-medium transition-all duration-200 rounded-lg outline-none whitespace-nowrap"
        :class="
          tab.id === activeTabId
            ? 'bg-white/10 text-white shadow-sm'
            : 'text-on-surface-variant/70 hover:text-white hover:bg-white/5'
        "
        @click="activeTabId = tab.id"
      >
        {{ tab.label }}
      </button>

      <div class="ml-auto flex items-center gap-2 pl-4">
        <!-- Кнопка сворачивания шапки -->
        <UiIconButton
          title="Скрыть панель инструментов (Ctrl+\)"
          class="text-on-surface-variant hover:text-white bg-white/5 hover:bg-white/10 border border-white/5 rounded-full"
          @click="emit('collapse')"
        >
          <ChevronUp class="size-4" />
        </UiIconButton>
      </div>
    </div>

    <!-- Нижний ряд: Инструменты активной вкладки -->
    <div
      role="toolbar"
      class="flex flex-wrap items-center gap-2 px-4 py-2.5 pb-3"
    >
      <!-- Современный «Капсульный» (Островной) дизайн для групп инструментов -->
      <template v-for="group in activeTab.groups" :key="group.id">
        <div
          class="flex items-center gap-0.5 bg-black/20 border border-white/5 rounded-xl p-0.5 shadow-inner"
        >
          <template v-for="item in group.items" :key="item.id">
            <UiDropdown
              v-if="item.type === 'select'"
              :model-value="selectState[item.id]"
              :options="item.options"
              :title="item.label"
              class="mx-0.5"
              @update:model-value="onSelect(item, $event)"
            />

            <UiIconButton
              v-else
              :title="titleOf(item)"
              class="rounded-lg hover:bg-white/10 text-on-surface hover:text-white transition-colors"
              @click="triggerFormat(item.action, item.value)"
            >
              <component :is="item.icon" class="size-(--toolbar-icon-size)" />
            </UiIconButton>
          </template>
        </div>
      </template>

      <!-- Разделитель перед системными функциями (выделение цветом) -->
      <div class="mx-1 h-7 w-px bg-(--toolbar-divider) opacity-50" />

      <!-- Быстрое выделение текущего блока цветом (Оформлено как капсула) -->
      <div
        class="flex items-center gap-1.5 bg-black/20 border border-white/5 rounded-xl p-1.5 px-2 shadow-inner"
        title="Выделить блок цветом"
      >
        <Palette class="size-3.5 text-on-surface-variant mr-1" />
        <button
          v-for="hl in BLOCK_HIGHLIGHTS"
          :key="hl.value"
          type="button"
          :title="hl.label"
          class="size-4 rounded-full border transition-all duration-200"
          :class="[
            hl.dot,
            currentHighlight === hl.value
              ? 'border-white ring-2 ring-accent/50 scale-110 shadow-[0_0_8px_rgba(255,255,255,0.3)]'
              : 'border-white/15 opacity-60 hover:opacity-100 hover:scale-110',
          ]"
          @click="triggerFormat('highlight', hl.value)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Убираем скроллбар для контейнера табов, оставляя возможность свайпать на мобилках */
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none; /* IE and Edge */
  scrollbar-width: none; /* Firefox */
}
</style>
