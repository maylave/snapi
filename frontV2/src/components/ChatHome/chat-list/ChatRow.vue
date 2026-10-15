<!-- src/components/ChatHome/chat-list/ChatRow.vue -->
<script setup lang="ts">
import { computed } from "vue";
import type { AppNode, ChatMeta } from "@/types/chat";

const props = defineProps<{
  node: AppNode;
}>();

const chatMeta = computed(
  () => props.node.metaDate.chat || ({} as Partial<ChatMeta>),
);
</script>

<template>
  <div
    class="flex items-center p-1.5 rounded-[var(--sidebar-item-radius,0.5rem)] cursor-pointer transition-colors hover:bg-white/5"
  >
    <!-- Аватарка чата -->
    <div
      class="w-8 h-8 rounded-full shrink-0 bg-gradient-to-br from-slate-700 to-slate-800 border border-white/10 flex items-center justify-center font-bold text-xs text-white mr-3 overflow-hidden shadow-sm"
    >
      <img
        v-if="chatMeta.avatarUrl"
        :src="chatMeta.avatarUrl"
        :alt="node.label"
        class="w-full h-full object-cover"
      />
      <span v-else>{{ node.label.charAt(0).toUpperCase() }}</span>
    </div>

    <!-- Название и превью сообщения -->
    <div class="flex-1 min-w-0">
      <div class="flex justify-between items-baseline mb-0.5">
        <h4 class="text-sm font-medium text-white truncate pr-2">
          {{ node.label }}
        </h4>
      </div>
      <div class="flex justify-between items-center">
        <p class="text-xs text-white/50 truncate pr-2">
          {{ chatMeta.lastMessagePreview || "Нет сообщений" }}
        </p>

        <!-- Счетчик непрочитанных -->
        <span
          v-if="chatMeta.unreadCount && chatMeta.unreadCount > 0"
          class="shrink-0 bg-sky-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[1.2rem] text-center"
        >
          {{ chatMeta.unreadCount }}
        </span>
      </div>
    </div>

    <!-- Кнопки действий из слота -->
    <div
      class="opacity-0 group-hover:opacity-100 transition-opacity ml-2 shrink-0"
    >
      <slot></slot>
    </div>
  </div>
</template>
