<script setup lang="ts">
import { ref, watch } from "vue";

// Пропсы и события для связи с родителем (например, шапкой)
const props = defineProps<{
  modelValue?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
  (e: "search", value: string): void;
}>();

const searchQuery = ref(props.modelValue ?? "");
const isFocused = ref(false);

// Следим за изменениями ввода и передаем наверх
watch(searchQuery, (newValue) => {
  emit("update:modelValue", newValue);
  emit("search", newValue);
});
</script>

<template>
  <div class="relative flex items-center">
    <div
      class="search-container flex items-center transition-all duration-300 ease-out cursor-text"
      :class="{ 'is-focused': isFocused || searchQuery.length > 0 }"
    >
      <!-- Иконка поиска -->
      <span
        class="search-icon flex items-center justify-center pl-3 pr-2 pointer-events-none"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <circle cx="11" cy="11" r="8"></circle>
          <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
        </svg>
      </span>

      <!-- Поле ввода -->
      <input
        v-model="searchQuery"
        type="text"
        placeholder="Search..."
        class="search-input bg-transparent border-none outline-none w-full text-sm pr-4 py-2"
        @focus="isFocused = true"
        @blur="isFocused = false"
      />

      <!-- Кнопка очистки (появляется, если есть текст) -->
      <button
        v-if="searchQuery"
        @click="searchQuery = ''"
        class="pr-3 text-[var(--header-icon)] hover:text-[var(--header-icon-active)] transition-colors"
        type="button"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.search-container {
  width: var(--search-width, 25rem);
  background-color: var(--header-glass-bg, rgba(30, 41, 59, 0.4));
  border: 1px solid var(--header-border, rgba(255, 255, 255, 0.1));
  border-radius: var(--radius-full, 9999px);
  backdrop-filter: blur(var(--menu-blur, 20px));
  -webkit-backdrop-filter: blur(var(--menu-blur, 20px));
  color: var(--header-text, var(--color-on-surface));
}

.search-container:hover {
  background-color: var(--header-glass-bg-focus, rgba(30, 41, 59, 0.7));
  border-color: var(--header-border-focus);
}

.search-container.is-focused {
  background-color: var(--header-glass-bg-focus, rgba(30, 41, 59, 0.7));
  border-color: var(--header-border-focus);
  box-shadow: 0 0 0 4px var(--header-glow-focus);
}

.search-icon {
  color: var(--header-icon, var(--color-on-surface-variant));
}

.search-container.is-focused .search-icon,
.search-container:hover .search-icon {
  color: var(--header-icon-active, var(--color-accent));
}

.search-input {
  color: var(--header-text, var(--color-on-surface));
}

.search-input::placeholder {
  color: var(--header-placeholder);
}
</style>
