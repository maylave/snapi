<!-- src/components/ui/AttachmentPicker.vue -->
<script setup lang="ts">
import type { Component } from "vue";
import { X as XIcon } from "lucide-vue-next";

export interface PickerItem {
  id: string;
  icon: Component | string;
  label: string;
  action?: () => void;
}

const props = withDefaults(
  defineProps<{
    items?: PickerItem[];
  }>(),
  {
    items: () => [],
  },
);

const emit = defineEmits<{ close: [] }>();

const handleClick = (item: PickerItem) => {
  if (item.action) {
    item.action();
  }
  emit("close");
};
</script>

<template>
  <!-- Убран класс fixed, чтобы не конфликтовал с absolute из родителя -->
  <div
    class="attachment-picker z-50 p-6 rounded-[var(--menu-radius)] border shadow-2xl backdrop-blur-xl"
    style="
      width: min(400px, 80vw);
      height: min(400px, 60vh);
      background: var(--menu-bg);
      border-color: var(--menu-border);
      box-shadow: var(--menu-shadow);
    "
    @click.stop
  >
    <!-- Заголовок -->
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-sm font-semibold" style="color: var(--menu-text)">
        Вложения
      </h3>
      <button
        type="button"
        @click="$emit('close')"
        class="size-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
        style="color: var(--menu-text-muted)"
      >
        <XIcon class="w-4 h-4" />
      </button>
    </div>

    <!-- Сетка иконок -->
    <div
      class="grid grid-cols-3 gap-3 h-[calc(100%-48px)] overflow-y-auto custom-scrollbar"
    >
      <button
        v-for="item in props.items"
        :key="item.id"
        type="button"
        @click="handleClick(item)"
        class="flex flex-col items-center justify-center gap-2 p-4 rounded-[var(--menu-item-radius)] transition-all duration-200 hover:scale-105 active:scale-95"
        style="
          background: color-mix(in srgb, var(--menu-hover) 50%, transparent);
        "
      >
        <!-- Безопасный рендеринг иконки -->
        <component
          :is="typeof item.icon === 'string' ? 'span' : item.icon"
          class="size-8 flex items-center justify-center text-2xl"
          style="color: var(--menu-text)"
        >
          {{ typeof item.icon === "string" ? item.icon : "" }}
        </component>

        <span class="text-xs font-medium" style="color: var(--menu-text)">
          {{ item.label }}
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: var(--menu-border);
  border-radius: var(--radius-full);
}
</style>
