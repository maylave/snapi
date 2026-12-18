<script setup lang="ts">
import { watch, onBeforeUnmount } from "vue";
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

const canOpen = () => !lock.locked && hasVerifiedProfile() && route.meta.requiresAuth

async function toggleQuickChat() {
  const main = getCurrentWindow()
  const mini = await WebviewWindow.getByLabel("mini-chat")
  if (!mini) return
  if (await mini.isVisible()) return mini.hide()
  if (!canOpen()) {
    await main.unminimize()
    await main.show()
    await main.setFocus()
    return
  }
  const monitor = await currentMonitor()
  if (monitor) {
    const size = await mini.outerSize()
    const { position, size: area } = monitor.workArea
    const margin = Math.round(16 * monitor.scaleFactor)
    await mini.setPosition(new PhysicalPosition(
      position.x + Math.max(0, area.width - size.width - margin),
      position.y + Math.max(0, area.height - size.height - margin)
    ))
  }
  if (!canOpen()) return
  await mini.show()
  await mini.setFocus()
}

if (isMainWindow) {
  watch(() => lock.locked, locked => {
    if (locked) modal.close()
  })
  if (isTauri()) {
    window.addEventListener("snapi-quick-chat", toggleQuickChat)
    onBeforeUnmount(() => window.removeEventListener("snapi-quick-chat", toggleQuickChat))
    watch([() => lock.locked, () => route.fullPath], async () => {
      if (!canOpen()) await (await WebviewWindow.getByLabel("mini-chat"))?.hide()
    })
  }
  useIdleLock()
  useDesktopTray()
  useInterfaceScale()
  useGlobalHotkeys()
}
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