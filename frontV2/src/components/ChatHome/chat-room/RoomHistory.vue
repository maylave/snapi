<script setup lang="ts">
// Позже ты вынесешь логику самих пузырей в отдельный компонент RoomMessage.vue
</script>

<template>
  <!-- flex-col выстраивает сообщения в колонку, gap-4 задает расстояние между ними -->
  <div class="flex flex-col gap-4">
    <!-- Пример: Входящее сообщение (прижато влево) -->
    <div
      class="self-start max-w-[70%] bg-[#2d1b4e]/80 backdrop-blur-md p-3 rounded-2xl rounded-tl-sm text-white shadow-lg"
    >
      <p class="text-sm">З лекцию дописать 3 страница</p>
      <span class="block mt-1 text-[10px] text-white/40 text-right">17:41</span>
    </div>

    <!-- Пример: Твое исходящее сообщение (прижато вправо) -->
    <div
      class="self-end max-w-[70%] bg-fuchsia-600/80 backdrop-blur-md p-3 rounded-2xl rounded-tr-sm text-white shadow-lg"
    >
      <p class="text-sm">Понял, сделаю к вечеру!</p>
      <span class="block mt-1 text-[10px] text-white/40 text-right">17:42</span>
    </div>
  </div>
</template>
