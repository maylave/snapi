<script setup lang="ts">
import { onMounted, ref } from "vue";
import { openUrl } from "@tauri-apps/plugin-opener";
import { invoke } from "@tauri-apps/api/core";
import UiButton from "@/components/ui/UiButton.vue";

const savedKey = "snapi.usb.device";
const saved = ref(localStorage.getItem(savedKey) === "1");
const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
const address = ref("");
const pcPort = ref<number>();
const emit = defineEmits<{ connectPc: [port: number] }>();
const webAddress = mobile ? "http://192.168.4.1/" : "http://192.168.77.1/";
const note = ref("");
const status = ref("");
const busy = ref(false);

async function run(action: () => Promise<void>) {
  busy.value = true;
  status.value = "";
  try {
    await action();
  } catch (error) {
    const message = String(error);
    status.value = /command .*not found/i.test(message)
      ? "Обновите приложение до сборки с поддержкой Snapi USB. Веб-панель платы доступна отдельно."
      : message;
  } finally {
    busy.value = false;
  }
}

function discover() {
  void run(async () => {
    address.value = "";
    address.value = await invoke<string>("discover_snapi_usb");
    localStorage.setItem(savedKey, "1");
    saved.value = true;
    status.value = "Плата подключена.";
  });
}

function forget() {
  localStorage.removeItem(savedKey);
  saved.value = false;
  address.value = "";
  note.value = "";
  status.value = "";
}

function openPanel() {
  void run(async () => {
    await openUrl(address.value ? "http://" + address.value + "/" : webAddress);
  });
}

onMounted(() => { if (saved.value) discover(); });

async function send(name: string, kind: "note" | "file", bytes: Uint8Array) {
  await invoke("send_to_snapi_usb", {
    name: encodeURIComponent(name),
    kind,
    data: Array.from(bytes),
  });
  status.value = "Сохранено на плате.";
}

function sendNote() {
  void run(async () => {
    await send("Сообщение", "note", new TextEncoder().encode(note.value));
    note.value = "";
  });
}

async function sendLarge(file: File) {
  if (file.size > 0xffffffff) throw new Error("Максимальный размер файла — чуть меньше 4 ГиБ.");
  const key = "usb-transfer:" + JSON.stringify([file.name, file.size, file.lastModified]);
  const id = localStorage.getItem(key) || Array.from(crypto.getRandomValues(new Uint8Array(16)),
    b => b.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(key, id);
  const call = (operation: string, offset = 0, data: number[] = []) => invoke<string>("usb_file_part", {
    operation, offset, data, address: address.value, id, name: encodeURIComponent(file.name), size: file.size,
  });
  let progress = await call("begin");
  for (;;) {
    const [current, position, waiting] = progress.split(",");
    const offset = Number(position);
    if (current !== id || !Number.isInteger(offset) || offset < 0 || offset > file.size) throw new Error("Передача прервана.");
    if (offset === file.size) break;
    status.value = "Передано " + Math.floor(100 * offset / file.size) + "%. Оставьте веб-панель ПК открытой.";
    if (Number(waiting) === 0) {
      const part = await file.slice(offset, offset + 32768).arrayBuffer();
      await call("part", offset, Array.from(new Uint8Array(part)));
    }
    await new Promise(resolve => setTimeout(resolve, 200));
    progress = await call("poll");
  }
  localStorage.removeItem(key);
  status.value = "Файл сохранён в браузере ПК.";
}

function sendFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  void run(async () => {
    if (file.size > 256 * 1024) return sendLarge(file);
    await send(file.name, "file", new Uint8Array(await file.arrayBuffer()));
  });
}
</script>

<template>
  <section class="space-y-3 rounded-xl border border-(--menu-border) bg-(--color-surface-container) p-4">
    <h3 class="font-medium">Snapi USB</h3>
    <p class="text-(--menu-text-muted)">
      {{ address ? "Подключено · " + address : saved ? "Сохранённое устройство · вне сети" : "USB-сетевое устройство" }}
    </p>
    <p v-if="!address && mobile" class="text-(--menu-text-muted)">
      Подключитесь к Wi-Fi «Snapi USB». Если телефон предложит отключиться из-за отсутствия интернета, останьтесь в сети.
    </p>
    <div class="flex flex-wrap gap-2">
      <UiButton v-if="!address" :label="saved ? 'Подключить снова' : 'Добавить устройство'" :disabled="busy" @click="discover" />
      <UiButton label="Веб-панель платы" :disabled="busy" @click="openPanel" />
      <UiButton v-if="saved" label="Забыть устройство" :disabled="busy" @click="forget" />
    </div>
    <template v-if="address">
      <div v-if="mobile" class="space-y-2">
        <label>P2P-порт из настроек Snapi на ПК
          <input v-model.number="pcPort" type="number" min="1" max="65535" class="w-24 rounded border p-1" />
        </label>
        <UiButton label="Подключить Snapi на ПК" :disabled="busy || !pcPort || pcPort < 1 || pcPort > 65535"
          @click="pcPort && emit('connectPc', pcPort)" />
      </div>
      <textarea v-model="note" aria-label="Сообщение для Snapi USB" placeholder="Сообщение"
        rows="2" class="w-full rounded-lg border border-(--menu-border) bg-(--color-surface-container) p-2" />
      <div class="flex flex-wrap items-center gap-2">
        <UiButton label="Отправить сообщение" :disabled="busy || !note.trim()" @click="sendNote" />
        <input type="file" aria-label="Отправить файл на Snapi USB" :disabled="busy" @change="sendFile" />
      </div>
    </template>
    <p v-if="status" role="status">{{ status }}</p>
  </section>
</template>
