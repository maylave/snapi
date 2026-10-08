<script setup lang="ts">
import RoomHeader from "./RoomHeader.vue";
import RoomHistory from "./RoomHistory.vue";
</script>

<template>
  <!-- Используем bg-transparent, чтобы сохранить эффект стекла -->
  <div class="flex flex-col h-full w-full bg-transparent">
    <!-- Шапка чата: фиксированная высота, не сжимается (shrink-0) -->
    <div class="shrink-0 border-b border-white/10">
      <RoomHeader />
    </div>

    <!-- История переписки: занимает всё оставшееся место (flex-1) и добавляет скролл (overflow-y-auto) -->
    <div class="flex-1 overflow-y-auto custom-scrollbar p-4">
      <RoomHistory />
    </div>
  </div>
</template>
