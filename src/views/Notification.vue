<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRoute } from "vue-router";
import { Bell, Check, CircleAlert, FileDown, MessageSquare, Shield, X } from "lucide-vue-next";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { useNotificationSize } from "@/composables/notification/useNotificationSize";
import { api } from "@/api/client";
import type { AppNotification, NotificationPreferences } from "@/api/protocol";

const route = useRoute();
const { moveToBottomRight, hideWindow } = useNotificationSize({ autoMove: false });
const current = ref<AppNotification>();
const queue: AppNotification[] = [];
const isCliOnly = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
let leaving = false;
let stopped = false;

const icon = computed(() => {
  const item = current.value;
  if (item?.state === "error" || item?.variant === "error" || item?.variant === "warning") return CircleAlert;
  if (item?.state === "completed" || item?.variant === "success") return Check;
  if (item?.type === "file") return FileDown;
  if (item?.type === "message") return MessageSquare;
  if (item?.type === "device") return Shield;
  return Bell;
});

function restartTimer() {
  clearTimeout(timer);
  timer = setTimeout(closeNotification, current.value?.state === "receiving" ? 3500 : 5000);
}

function closeNotification() {
  if (!current.value) return;
  clearTimeout(timer);
  leaving = true;
  current.value = undefined;
}

function showNext() {
  if (stopped || leaving || current.value) return;
  const item = queue.shift();
  if (!item) return;
  current.value = item;
  void moveToBottomRight();
  restartTimer();
}

function enqueue(item: AppNotification) {
  if (stopped || (isCliOnly.value && current.value)) return;
  if (item.id && current.value?.id === item.id) {
    current.value = item;
    restartTimer();
    return;
  }
  const index = item.id ? queue.findIndex(queued => queued.id === item.id) : -1;
  if (index >= 0) queue.splice(index, 1, item);
  else {
    if (queue.length >= 8) queue.shift();
    queue.push(item);
  }
  showNext();
}

function allowed(item: AppNotification, settings: NotificationPreferences) {
  if (!settings.enabled) return false;
  switch (item.type) {
    case "startup": return settings.startup;
    case "message": return settings.messages;
    case "device": return settings.devices;
    case "file": return settings.files;
    default: return settings.plugins?.[item.type] !== false;
  }
}

async function afterLeave() {
  leaving = false;
  showNext();
  if (current.value) return;
  await hideWindow();
  if (current.value) await moveToBottomRight();
  else if (isCliOnly.value) await getCurrentWebviewWindow().destroy().catch(() => {});
}

const unbind = api.on("notification:custom", enqueue);
const unbindSettings = api.on("settings:notifications:changed", settings => {
  const remaining = queue.filter(item => allowed(item, settings));
  queue.splice(0, queue.length, ...remaining);
  if (current.value && !allowed(current.value, settings)) closeNotification();
});

function subscribeWindow() {
  if (!isTauri() || isCliOnly.value || getCurrentWebviewWindow().label !== "notification") return;
  void api.request("notification:subscribe-window").catch(() => {});
}

let unbindOpen: (() => void) | undefined;
onMounted(async () => {
  const cli = isTauri()
    ? await invoke<AppNotification | null>("get_cli_notification").catch(() => null)
    : null;
  if (stopped) return;
  if (cli) {
    isCliOnly.value = true;
    enqueue(cli);
    return;
  }
  if (route.query.title || route.query.body) {
    enqueue({
      title: String(route.query.title || "Snapi"),
      body: String(route.query.body || ""),
      type: String(route.query.type || "system"),
    });
  }
  unbindOpen = api.onOpen(subscribeWindow);
});

onUnmounted(() => {
  stopped = true;
  unbind();
  unbindSettings();
  unbindOpen?.();
  clearTimeout(timer);
});
</script>

<template>
  <div class="notice-window">
    <Transition name="notice" @after-leave="afterLeave">
      <article
        v-if="current"
        class="notice-card"
        :class="['notice-card--' + (current.state ?? current.variant ?? 'info')]"
        role="status"
        aria-live="polite"
      >
        <span class="notice-icon"><component :is="icon" :size="21" aria-hidden="true" /></span>
        <div class="notice-content">
          <div class="notice-title">{{ current.title }}</div>
          <div class="notice-body">{{ current.body }}</div>
        </div>
        <button type="button" class="notice-close" aria-label="Закрыть уведомление" @click="closeNotification">
          <X :size="17" aria-hidden="true" />
        </button>
        <div v-if="current.state === 'receiving'" class="notice-progress" aria-hidden="true"><span></span></div>
      </article>
    </Transition>
  </div>
</template>

<style scoped>
.notice-window { display: grid; align-items: end; width: 100vw; min-height: 100vh; padding: 10px; }
.notice-card {
  --notice-accent: var(--color-accent, #38bdf8);
  display: grid;
  position: relative;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 12px;
  padding: 14px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--notice-accent) 26%, transparent);
  border-radius: 17px;
  background: var(--color-surface-container, #152236);
  color: var(--color-on-surface, white);
  box-shadow: var(--menu-shadow);
}
.notice-card--completed, .notice-card--success { --notice-accent: #34d399; }
.notice-card--error { --notice-accent: #fb7185; }
.notice-card--warning { --notice-accent: #fbbf24; }
.notice-icon {
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  border-radius: 12px;
  color: var(--notice-accent);
  background: color-mix(in srgb, currentColor 14%, transparent);
}
.notice-card--completed .notice-icon { animation: notice-check 420ms ease both; }
.notice-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .9rem; font-weight: 650; }
.notice-body { margin-top: 3px; overflow-wrap: anywhere; font-size: .8rem; color: var(--color-on-surface-variant, #bdcadd); line-clamp: 2; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.notice-close { display: grid; place-items: center; width: 29px; height: 29px; border-radius: 8px; }
.notice-close:hover { background: rgb(255 255 255 / 10%); }
.notice-progress { position: absolute; inset: auto 0 0; height: 3px; background: color-mix(in srgb, var(--notice-accent) 15%, transparent); }
.notice-progress span { display: block; width: 38%; height: 100%; background: var(--notice-accent); animation: notice-progress 1.4s ease-in-out infinite; }
.notice-enter-active, .notice-leave-active { transition: opacity 180ms ease, transform 180ms ease; }
.notice-enter-from, .notice-leave-to { opacity: 0; transform: translateY(8px) scale(.98); }
@keyframes notice-check { from { transform: scale(.75); } 55% { transform: scale(1.13); } to { transform: scale(1); } }
@keyframes notice-progress { from { transform: translateX(-100%); } to { transform: translateX(265%); } }
@media (prefers-reduced-motion: reduce) {
  .notice-enter-active, .notice-leave-active { transition: none; }
  .notice-card--completed .notice-icon, .notice-progress span { animation: none; }
}
</style>
