<template>
  <div class="px-4 py-5">
    <div class="flex items-center gap-3">
      <div class="flex items-center"></div>
      <h3
        @click="layout.toggleRightInfo"
        class="liquid-glass relative text-on-surface font-medium text-headline-md tracking-tight py-3 rounded-xl text-mg w-full transition-all duration-300 ease-out overflow-hidden cursor-pointer hover:bg-white/5 flex items-center"
      >
        <div
          class="w-12 h-12 rounded-full absolute top-0 left-0 border border-white/10 z-25"
          :class="`bg-gradient-to-br ${getAvatarColor(props.title)}`"
        >
          <div
            class="flex justify-center items-center h-full font-semibold text-white text-center leading-tight text-2xl"
          >
            {{ props.title.charAt(0) || "Ч".charAt(0) }}
          </div>
        </div>
        <div class="relative pl-14">{{ props.title || "Чат" }}</div>
      </h3>
      <div class="relative flex-1 flex justify-end pr-10 gap-4">
        <div
          @click="activateSearch"
          class="liquid-glass flex items-center gap-2 h-12 px-2.5 rounded-full border backdrop-blur-xl overflow-hidden transition-all duration-300 ease-out cursor-text"
          :class="[
            isExpanded() ? 'w-100 pr-3' : 'w-25',
            isSearchFocused
              ? 'border-sky-500/40 bg-slate-800/70 shadow-lg shadow-sky-500/10'
              : 'border-white/10 bg-slate-800/40 shadow-md shadow-black/10',
          ]"
        >
          <svg
            class="w-5 h-5 flex-shrink-0 transition-colors duration-200"
            :class="isSearchFocused ? 'text-sky-400' : 'text-slate-400'"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>

          <input
            ref="searchInput"
            v-model="searchQuery"
            @input="handleSearch"
            @focus="isSearchFocused = true"
            @blur="isSearchFocused = false"
            type="text"
            placeholder="Поиск по чату..."
            class="min-w-0 bg-transparent text-slate-200 placeholder:text-slate-500 focus:outline-none text-sm transition-opacity duration-200"
            :class="
              isExpanded()
                ? 'flex-1 opacity-100 delay-100'
                : 'w-0 opacity-0 pointer-events-none'
            "
          />

          <button
            v-if="searchQuery"
            @click.stop="clearSearch"
            class="flex-shrink-0 p-1 hover:bg-white/10 rounded-full transition-colors text-slate-400 hover:text-white"
          >
            <svg
              class="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";

// Определяем типы для пропсов
interface Props {
  title?: string;
}

const props = withDefaults(defineProps<Props>(), {
  title: "Чат",
});

// Заглушка для layout (замените на реальный import или inject)
const layout = {
  toggleRightInfo: () => {
    console.log("Toggle right info");
  },
};

// Состояние поиска
const searchQuery = ref("");
const isSearchFocused = ref(false);
const searchInput = ref<HTMLInputElement | null>(null);

// Функция для получения цвета аватара
const getAvatarColor = (title?: string): string => {
  const colors = [
    "from-blue-500 to-purple-600",
    "from-green-500 to-teal-600",
    "from-orange-500 to-red-600",
    "from-pink-500 to-rose-600",
    "from-indigo-500 to-blue-600",
  ];

  if (!title) return colors[0];

  const index = title.charCodeAt(0) % colors.length;
  return colors[index];
};

// Проверка, развернут ли поиск
const isExpanded = (): boolean => {
  return isSearchFocused.value || searchQuery.value.length > 0;
};

// Активация поиска
const activateSearch = (): void => {
  if (searchInput.value) {
    searchInput.value.focus();
  }
};

// Обработка поиска
const handleSearch = (): void => {
  // Здесь можно добавить логику поиска
  console.log("Search query:", searchQuery.value);
};

// Очистка поиска
const clearSearch = (): void => {
  searchQuery.value = "";
  if (searchInput.value) {
    searchInput.value.focus();
  }
};
</script>
