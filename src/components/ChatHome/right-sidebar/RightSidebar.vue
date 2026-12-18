<!-- src/components/ChatHome/right-sidebar/RightSidebar.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { useAppStore } from "@/stores/appLayout";
import { useNodeStore } from "@/stores/node";

import SidebarHeader from "./SidebarHeader.vue";
import SidebarChatProfile from "./SidebarChatProfile.vue";

import MenuTabMedia from "./MenuTabMedia.vue";

const appStore = useAppStore();
const nodeStore = useNodeStore();

const activeChatNode = computed(() =>
  nodeStore.nodes.find((n) => n.id === nodeStore.activeChatId),
);
</script>

<template>
  <aside
    class="right-sidebar bg-(--chat-panel-bg) backdrop-blur-xl border-l border-(--menu-border) text-(--chat-panel-text) transition-all duration-300 ease-in-out overflow-hidden shrink-0"
    :class="{ 'is-hidden': !appStore.isRightSidebarOpen }"
  >
    <div class="right-sidebar-content h-full flex flex-col">
      <!-- Шапка -->
      <SidebarHeader @close="appStore.setRightSidebar(false)" />

      <!-- Основная прокручиваемая область -->
      <div
        class="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar min-h-0"
      >
        <!-- Профиль текущего чата -->
        <SidebarChatProfile :chat="activeChatNode" />

        <MenuTabMedia :chat-id="nodeStore.activeChatId" />
      </div>
    </div>
  </aside>
</template>

<style scoped>
.right-sidebar {
  --chat-panel-bg: var(--chat-panel-bg-custom, var(--menu-bg));
  --chat-panel-text: var(--chat-panel-text-custom, var(--menu-text));
  --chat-panel-accent: var(--chat-panel-accent-custom, var(--color-accent));
  --chat-panel-accent-text: var(--chat-panel-accent-text-custom, var(--color-on-primary, #111827));
  width: var(--right-sidebar-width, 320px);
  height: var(--snapi-viewport-height, 100vh);
}

.right-sidebar-content { width: var(--right-sidebar-width, 320px); }

.right-sidebar.is-hidden {
  width: 0 !important;
  border-left-width: 0;
  opacity: 0;
}

.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.12);
  border-radius: 4px;
}
</style>
