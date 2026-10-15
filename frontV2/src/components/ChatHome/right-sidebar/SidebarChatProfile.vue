<!-- src/components/ChatHome/right-sidebar/SidebarChatProfile.vue -->
<script setup lang="ts">
import { computed } from "vue";
import type { AppNode } from "@/types/chat";

const props = defineProps<{
  chat?: AppNode;
}>();

const title = computed(() => props.chat?.label || "Общий чат");
const firstLetter = computed(() => title.value.charAt(0).toUpperCase());
</script>

<template>
  <div
    class="flex flex-col items-center text-center pt-1 pb-2 border-b border-white/5"
  >
    <div
      class="w-16 h-16 rounded-full bg-gradient-to-br from-[var(--color-accent,#38bdf8)] to-[var(--color-tertiary,#818cf8)] mb-2.5 flex items-center justify-center text-xl font-bold text-white shadow-lg"
    >
      {{ firstLetter }}
    </div>
    <h2 class="text-base font-semibold text-white truncate max-w-full px-2">
      {{ title }}
    </h2>
    <p class="text-[11px] text-white/40 mt-0.5">
      Локальная P2P комната • Активна
    </p>
  </div>
</template>
