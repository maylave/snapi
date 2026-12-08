<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { api } from "@/api/client";
import type { DeviceInfo } from "@/api/protocol";
import UiButton from "@/components/ui/UiButton.vue";
import { useDeviceNamesStore } from "@/stores/deviceNames";

const emit = defineEmits<{ close: []; created: [chatId: string] }>();
const dialog = ref<HTMLDialogElement>();
const names = useDeviceNamesStore();
const devices = ref<DeviceInfo[]>([]);
type NearbyDevice = { deviceId: string; hostname: string; ip: string; port: number };
const nearby = ref<NearbyDevice[]>([]);
const available = computed(() => devices.value.filter(device => device.status !== "blocked"));
const unconnected = computed(() => nearby.value.filter(peer =>
  !devices.value.some(device => device.deviceId === peer.deviceId)));
const selected = ref<string[]>([]);
const connecting = ref<string>();
const notice = ref("");
const name = ref("");
const loading = ref(true);
const busy = ref(false);
const error = ref("");

let refreshId = 0;
async function refreshDevices() {
  const requestId = ++refreshId;
  loading.value = true;
  try {
    const [known, discovered] = await Promise.all([api.request("device:list"), api.request("device:nearby")]);
    if (requestId !== refreshId) return;
    devices.value = known;
    nearby.value = discovered;
    selected.value = selected.value.filter(id => known.some(device => device.deviceId === id && device.status === "trusted"));
    for (const device of discovered) names.remember(device.deviceId, device.hostname);
    for (const device of devices.value) names.remember(device.deviceId, device.hostname);
  } catch {
    if (requestId === refreshId) error.value = "Не удалось загрузить список устройств.";
  } finally {
    if (requestId === refreshId) loading.value = false;
  }
}

async function pair(deviceId: string, peer?: NearbyDevice) {
  if (connecting.value || busy.value) return;
  connecting.value = deviceId;
  error.value = "";
  notice.value = "";
  try {
    if (peer) {
      const connection = await api.request("device:connect", { ip: peer.ip, port: peer.port });
      if (connection.device?.deviceId !== deviceId || connection.device.status === "blocked") {
        throw new Error("Подключённое устройство не совпадает с выбранным.");
      }
    }
    await api.request("device:approve", { deviceId });
    await refreshDevices();
    if (devices.value.some(device => device.deviceId === deviceId && device.status === "trusted") &&
        !selected.value.includes(deviceId)) selected.value.push(deviceId);
    notice.value = "На втором устройстве в настройках выберите «Подтвердить для групп» рядом с этим компьютером.";
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "Не удалось подключить устройство.";
  } finally {
    connecting.value = undefined;
  }
}

async function discover() {
  error.value = "";
  try {
    await api.request("device:discover");
    await refreshDevices();
  } catch {
    error.value = "Не удалось обновить список устройств.";
  }
}

const stopDiscovered = api.on("device:discovered", () => void refreshDevices());
const stopStatus = api.on("device:status-changed", () => void refreshDevices());
onMounted(() => {
  dialog.value?.showModal();
  void refreshDevices();
});
onUnmounted(() => {
  refreshId++;
  stopDiscovered();
  stopStatus();
});

async function create() {
  if (busy.value || connecting.value || !selected.value.length || !name.value.trim()) return;
  busy.value = true;
  error.value = "";
  try {
    const chat = await api.request("chat:group:create", { name: name.value.trim(), deviceIds: selected.value });
    emit("created", chat.id);
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "Не удалось создать группу.";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <dialog ref="dialog" class="group-dialog" aria-labelledby="group-title" @cancel.prevent="!busy && emit('close')">
    <form class="grid gap-4" @submit.prevent="create">
      <h2 id="group-title" class="text-lg font-semibold">Групповой чат</h2>
      <label class="grid gap-1">
        Название группы
        <input v-model="name" class="group-field" maxlength="100" required />
      </label>
      <fieldset class="grid min-w-0 gap-2">
        <legend class="mb-2">Устройства для группы</legend>
        <p v-if="loading" class="text-on-surface-variant" role="status">Загружаем устройства…</p>
        <p v-else-if="!available.length && !unconnected.length && !error" class="text-on-surface-variant">Включите Snapi на другом устройстве в этой сети.</p>
        <div v-for="device in available" :key="device.deviceId" class="group-field flex items-center justify-between gap-2 wrap-anywhere">
          <label v-if="device.status === 'trusted'" class="flex items-center gap-2">
            <input v-model="selected" type="checkbox" :value="device.deviceId" />
            {{ names.label(device.deviceId) }}
          </label>
          <template v-else>
            <span>{{ names.label(device.deviceId) }}</span>
            <UiButton label="Подтвердить" :disabled="!!connecting || busy" @click="pair(device.deviceId)" />
          </template>
        </div>
        <div v-for="device in unconnected" :key="device.deviceId" class="group-field flex items-center justify-between gap-2 wrap-anywhere">
          <span>{{ device.hostname || names.label(device.deviceId) }}</span>
          <UiButton label="Подключить и подтвердить" :disabled="!!connecting || busy" @click="pair(device.deviceId, device)" />
        </div>
        <UiButton class="justify-self-start" label="Обновить список" :disabled="loading || !!connecting || busy" @click="discover" />
      </fieldset>
      <p v-if="notice" role="status" class="text-on-surface-variant">{{ notice }}</p>
      <p v-if="error" role="alert" class="text-error">{{ error }}</p>
      <div class="flex flex-wrap justify-end gap-2">
        <UiButton label="Отмена" variant="ghost" :disabled="busy" @click="emit('close')" />
        <UiButton label="Создать группу" type="submit" :disabled="busy || !!connecting || !selected.length || !name.trim()" @click="create" />
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.group-dialog {
  box-sizing: border-box;
  width: min(440px, calc(100% - 24px));
  max-height: 85%;
  margin: auto;
  padding: 20px;
  overflow: auto;
  border: 1px solid var(--menu-border);
  border-radius: var(--menu-radius);
  background: var(--color-surface-container);
  color: var(--menu-text);
  box-shadow: var(--menu-shadow);
}
.group-dialog::backdrop { background: rgb(0 0 0 / 55%); }
.group-field {
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--menu-border);
  border-radius: var(--menu-item-radius);
  background: var(--color-surface-container-lowest);
}
.group-field:focus-within { outline: 1px solid var(--color-accent); }
</style>
