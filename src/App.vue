<script setup lang="ts">
import { watch, onMounted } from "vue";
import { RouterView, useRoute } from "vue-router";

import { isTauri } from "@tauri-apps/api/core";

import {
  getCurrentWindow,
  currentMonitor
} from "@tauri-apps/api/window";

import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { PhysicalPosition } from "@tauri-apps/api/dpi";

import ChatMiniView from "@/views/ChatMiniView.vue";
import AppLockScreen from "@/components/ui/AppLockScreen.vue";

import { useAppLockStore } from "@/stores/appLock";
import { useModalStore } from "@/stores/appModal";

import { useIdleLock } from "@/composables/useIdleLock";
import { useDesktopTray } from "@/composables/useDesktopTray";
import { useInterfaceScale } from "@/composables/useInterfaceScale";
import { useGlobalHotkeys } from "@/composables/useGlobalHotkeys";

import { hasVerifiedProfile } from "@/utils/profileSession";

// ========================================
// STORES
// ========================================

const route = useRoute();
const lock = useAppLockStore();
const modal = useModalStore();

// ========================================
// WINDOW
// ========================================

const windowLabel = isTauri()
  ? getCurrentWindow().label
  : "main";

const isMainWindow = windowLabel === "main";
const isMiniChat = windowLabel === "mini-chat";

// ========================================
// OPEN MINI CHAT
// ========================================

async function openMiniChat() {
  if (!isTauri() || !isMainWindow) return;

  if (
    lock.locked ||
    !hasVerifiedProfile() ||
    !route.meta.requiresAuth
  ) return;

  try {
    const win = await WebviewWindow.getByLabel("mini-chat");

    if (!win) {
      console.error("Mini-chat window not found");
      return;
    }

    const monitor = await currentMonitor();

    if (monitor) {
      const size = await win.outerSize();
      const area = monitor.workArea;

      const margin = Math.round(
        16 * monitor.scaleFactor
      );

      const x =
        area.position.x +
        area.size.width -
        size.width -
        margin;

      const y =
        area.position.y +
        area.size.height -
        size.height -
        margin;

      await win.setPosition(
        new PhysicalPosition(x, y)
      );
    }

    // Повторная проверка перед отображением
    if (
      lock.locked ||
      !hasVerifiedProfile() ||
      !route.meta.requiresAuth
    ) return;

    await win.show();

  } catch (error) {
    console.error("[MiniChat] Open error:", error);
  }
}

// ========================================
// HIDE MINI CHAT
// ========================================

async function hideMiniChat() {
  if (!isTauri()) return;

  try {
    const win = await WebviewWindow.getByLabel("mini-chat");

    if (win) {
      await win.hide();
    }
  } catch (error) {
    console.error("[MiniChat] Hide error:", error);
  }
}

// ========================================
// SYNC MINI CHAT
// ========================================

async function syncMiniChat() {
  if (
    lock.locked ||
    !hasVerifiedProfile() ||
    !route.meta.requiresAuth
  ) {
    await hideMiniChat();
    return;
  }

  await openMiniChat();
}

// ========================================
// MAIN WINDOW
// ========================================

if (isMainWindow) {
  watch(
    () => lock.locked,
    (locked) => {
      if (locked) {
        modal.close();
      }

      void syncMiniChat();
    }
  );

  watch(
    () => route.fullPath,
    () => {
      void syncMiniChat();
    }
  );

  useIdleLock();
  useDesktopTray();
  useInterfaceScale();
  useGlobalHotkeys();
}

// ========================================
// MOUNTED
// ========================================

onMounted(() => {
  if (isMainWindow && isTauri()) {
    void syncMiniChat();
  }
});
</script>

<template>
  <!-- Отдельное окно мини-чата -->
  <ChatMiniView v-if="isMiniChat" />

  <!-- Экран блокировки -->
  <AppLockScreen
    v-else-if="
      lock.locked &&
      route.name !== 'notification' &&
      route.name !== 'installer'
    "
  />

  <!-- Основное приложение -->
  <RouterView v-else />
</template>