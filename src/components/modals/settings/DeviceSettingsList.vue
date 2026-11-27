<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { api } from "@/api/client";
import type { DeviceInfo } from "@/api/protocol";
const devices = ref<DeviceInfo[]>([]);
const message = ref("Загрузка устройств…");
let revision = 0;

async function refresh() {
  const request = ++revision;
  try {
    const list = await api.request("device:list");
    if (request !== revision) return;
    devices.value = list;
    message.value = list.length ? "" : "Устройства пока не найдены";
  } catch {
    if (request === revision) message.value = "Не удалось загрузить список устройств";
  }
}
async function approve(deviceId: string) {
  try { await api.request("device:approve", { deviceId }); }
  catch { message.value = "Не удалось разрешить подключение"; }
}
const unsubscribe = [
  api.on("device:online", refresh),
  api.on("device:permission-request", refresh),
  api.on("device:status-changed", refresh),
];
onMounted(refresh);
onUnmounted(() => { revision++; unsubscribe.forEach(stop => stop()); });
</script>

<template>
  <div class="w-full space-y-2 text-sm">
    <p v-if="message" role="status" class="text-(--menu-text-muted)">{{ message }}</p>
    <ul v-if="devices.length" class="space-y-1">
      <li v-for="device in devices" :key="device.deviceId" class="flex flex-wrap justify-between gap-2 rounded-lg bg-(--menu-hover) px-3 py-2">
        <span>{{ device.deviceId }} · {{ device.ipAddress }}</span>
        <span>{{ { trusted: "Доверенное", pending: "Ожидает разрешения", blocked: "Заблокировано" }[device.status] }}</span>
        <button v-if="device.status === 'pending'" type="button" class="rounded bg-accent px-2 py-1" @click="approve(device.deviceId)">Разрешить</button>
      </li>
    </ul>
  </div>
</template>
