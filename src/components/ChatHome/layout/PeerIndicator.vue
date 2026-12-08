<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { ArrowDown, ArrowUp, RefreshCw } from "lucide-vue-next";
import { api } from "@/api/client";
import type { DeviceInfo, ServerEvents } from "@/api/protocol";

const opened = ref(false);
const root = ref<HTMLElement>();
const trigger = ref<HTMLButtonElement>();
const devices = ref<DeviceInfo[]>([]);
const transfers = ref<(ServerEvents["file:transfer"] & { key: string })[]>([]);
const active = computed(() => transfers.value.filter(item => item.status === "started" || item.status === "transferring"));
const sending = computed(() => active.value.some(item => item.type === "upload"));
const receiving = computed(() => active.value.some(item => item.type === "download"));
const exchanging = computed(() => devices.value.some(device => device.transferring === true));
const timers = new Map<string, ReturnType<typeof setTimeout>>();
let interval: ReturnType<typeof setInterval>;
let loading = false;

async function refresh() {
  if (loading) return;
  if (api.status.value !== "open") {
    devices.value = [];
    return;
  }
  loading = true;
  try {
    devices.value = (await api.request("device:list")).filter(device => device.connected === true && device.status === "trusted");
  } catch {
    devices.value = [];
  } finally {
    loading = false;
  }
}

function onTransfer(event: ServerEvents["file:transfer"]) {
  const key = event.type + ":" + event.fileId;
  clearTimeout(timers.get(key));
  timers.delete(key);
  transfers.value = [{ ...event, key }, ...transfers.value.filter(item => item.key !== key)].slice(0, 30);
  const finished = event.status === "completed" || event.status === "error";
  timers.set(key, setTimeout(() => {
    transfers.value = transfers.value.filter(item => item.key !== key);
    timers.delete(key);
  }, finished ? 5000 : 120000));
}

function toggle() {
  opened.value = !opened.value;
  if (opened.value) void refresh();
}

function close() {
  if (!opened.value) return;
  opened.value = false;
  trigger.value?.focus();
}

function outside(event: PointerEvent) {
  if (opened.value && !root.value?.contains(event.target as Node)) opened.value = false;
}

const unsubscribe = api.on("file:transfer", onTransfer);
onMounted(() => {
  void refresh();
  interval = setInterval(refresh, 2000);
  document.addEventListener("pointerdown", outside);
});
onUnmounted(() => {
  unsubscribe();
  clearInterval(interval);
  timers.forEach(timer => clearTimeout(timer));
  document.removeEventListener("pointerdown", outside);
});
</script>

<template>
  <div ref="root" class="network" @keydown.esc.stop="close">
    <button ref="trigger" class="network__button" type="button" aria-controls="network-panel"
      :aria-expanded="opened" :aria-label="`Устройств в сети: ${devices.length}. Активных передач: ${active.length}`"
      @click="toggle">
      <span class="network__indicator">
        <span class="network__dot" :data-empty="!devices.length" aria-hidden="true"></span>
        <span>{{ devices.length }}</span>
      </span>
      <span v-if="active.length || exchanging" class="network__indicator">
        <span class="network__arrows" aria-hidden="true">
          <ArrowDown v-if="receiving" class="network__icon network__icon--download" />
          <ArrowUp v-if="sending" class="network__icon network__icon--upload" />
          <RefreshCw v-if="exchanging && !active.length" class="network__icon network__icon--sync" />
        </span>
        <span v-if="active.length">{{ active.length }}</span>
      </span>
    </button>

    <div v-show="opened" id="network-panel" class="network__panel">
      <section class="network__section">
        <h2>Устройства в сети</h2>
        <ul>
          <li v-if="!devices.length" class="network__meta">Нет подключённых устройств</li>
          <li v-for="device in devices" :key="device.deviceId" class="network__device">
            <span class="network__dot" aria-hidden="true"></span>
            <span>{{ device.hostname || 'Устройство ' + device.deviceId.slice(-6).toUpperCase() }}</span>
          </li>
        </ul>
      </section>

      <section class="network__section">
        <h2>Активные передачи</h2>
        <ul>
          <li v-if="!transfers.length" class="network__meta">{{ exchanging ? 'Синхронизация данных' : 'Сейчас ничего не передаётся' }}</li>
          <li v-for="item in transfers" :key="item.key" class="network__file" :data-type="item.type">
            <strong>{{ item.fileName }}</strong>
            <span class="network__meta">{{ item.type === 'upload' ? 'Отправка' : 'Скачивание' }}</span>
            <progress v-if="item.status !== 'error'" :value="item.status === 'started' ? undefined : item.progress"
              max="100" :aria-label="'Прогресс файла ' + item.fileName" />
            <span v-if="item.status !== 'started'" class="network__meta">
              {{ item.status === 'error' ? 'Ошибка передачи' : item.progress + '%' }}
            </span>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.network {
  display: inline-block;
  font-variant-numeric: tabular-nums;
}

.network__button,
.network__indicator,
.network__arrows {
  display: inline-flex;
  align-items: center;
}

.network__button {
  gap: 3px;
  min-height: 28px;
  padding: 0 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--color-on-surface);
  font: inherit;
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
}

.network__button:hover,
.network__button[aria-expanded="true"] {
  background: color-mix(in srgb, var(--color-surface-container) 40%, transparent);
}

.network__button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.network__indicator {
  gap: 2px;
}

.network__arrows {
  gap: 0;
}

.network__dot {
  width: 7px;
  height: 7px;
  flex: 0 0 7px;
  border-radius: 50%;
  background: #22c55e;
}

.network__button .network__dot {
  width: 6px;
  height: 6px;
  flex-basis: 6px;
}

.network__dot[data-empty="true"] {
  background: #94a3b8;
}

.network__icon {
  width: 11px;
  height: 11px;
  flex-shrink: 0;
}

.network__icon--download {
  color: #0369a1;
}

.network__icon--upload {
  color: #7c3aed;
}

.network__icon--sync {
  color: #047857;
}

.network__panel {
  position: absolute;
  z-index: 1;
  top: calc(100% + 6px);
  right: 0;
  width: min(320px, calc(100vw - 32px));
  max-height: min(calc(var(--snapi-viewport-height, 100dvh) * 0.7), 480px);
  overflow: auto;
  padding: 14px;
  border: 1px solid var(--menu-border);
  border-radius: var(--menu-radius);
  background: var(--menu-bg);
  color: var(--menu-text);
  backdrop-filter: blur(var(--menu-blur));
  box-shadow: var(--menu-shadow);
}

.network__panel h2 {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
}

.network__section+.network__section {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--menu-border);
}

.network__panel ul {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.network__device {
  display: flex;
  align-items: center;
  gap: 7px;
  overflow-wrap: anywhere;
}

.network__file {
  display: grid;
  gap: 4px;
  padding: 8px;
  border-radius: var(--menu-item-radius);
  background: var(--menu-hover);
  overflow-wrap: anywhere;
}

.network__meta {
  color: var(--menu-text-muted);
  font-size: 12px;
}

.network__file progress {
  width: 100%;
  height: 6px;
  accent-color: #7dd3fc;
}

.network__file[data-type="upload"] progress {
  accent-color: #c4b5fd;
}

.network__file[data-type="sync"] progress {
  accent-color: #6ee7b7;
}
@media (max-width: 767px) {
  .network__button { min-width: 44px; min-height: 44px; justify-content: center; }
  .network__panel { max-height: calc(var(--snapi-viewport-height, 100dvh) * 0.6); }
}
</style>
