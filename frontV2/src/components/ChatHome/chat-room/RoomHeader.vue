<script setup lang="ts">
// В будущем здесь можно принимать props: имя чата, аватар, статус
</script>

<template>
  <div
    class="flex items-center justify-between p-4 bg-black/20 backdrop-blur-md"
  >
    <!-- Левая часть: Аватар и название -->
    <div class="flex items-center gap-3">
      <!-- Заглушка аватара -->
      <div
        class="flex items-center justify-center w-10 h-10 rounded-full bg-fuchsia-700 text-white font-bold"
      >
        Л
      </div>
      <!-- Текст -->
      <div class="flex flex-col">
        <span class="font-semibold text-white"
          >лекции по предпринимательству</span
        >
        <span class="text-xs text-white/50">В сети</span>
      </div>
    </div>

    <!-- Правая часть: Кнопки действий (поиск, настройки) -->
    <div class="flex gap-2 text-white/60">
      <button class="p-2 hover:text-white transition">
        <!-- Место для иконки поиска или вызова правой панели -->
        <svg
          class="w-5 h-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          ></path>
        </svg>
      </button>
    </div>
  </div>
</template>
