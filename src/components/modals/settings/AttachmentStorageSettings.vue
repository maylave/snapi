<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/api/client";
import type { AttachmentFailure } from "@/api/protocol";
import UiButton from "@/components/ui/UiButton.vue";
import UiInput from "@/components/ui/UiInput.vue";
import ConfirmAction from "@/components/ui/ConfirmAction.vue";
import { useDeviceNamesStore } from "@/stores/deviceNames";

const props = defineProps<{ control: "folder" | "history" }>();
const names = useDeviceNamesStore();
const directory = ref("");
const saved = ref("");
const confirming = ref(false);
const busy = ref(false);
const historyOpen = ref(false);
const failures = ref<AttachmentFailure[]>([]);
const status = ref("");
const error = ref("");

async function loadFolder() {
  try {
    const result = await api.request("attachment:folder:get");
    directory.value = saved.value = result.directory;
  } catch { error.value = "Не удалось получить настройки папки."; }
}

function askToSave() {
  if (!busy.value && directory.value.trim() !== saved.value) confirming.value = true;
}

async function confirmSave(approved: boolean) {
  confirming.value = false;
  if (!approved || busy.value) return;
  busy.value = true;
  error.value = "";
  status.value = "";
  try {
    const result = await api.request("attachment:folder:set", { directory: directory.value.trim() });
    directory.value = saved.value = result.directory;
    status.value = saved.value ? "Папка сохранена." : "Дополнительные копии отключены.";
  } catch (reason) { error.value = reason instanceof Error ? reason.message : String(reason); }
  finally { busy.value = false; }
}

async function showHistory() {
  historyOpen.value = true;
  error.value = "";
  busy.value = true;
  try { failures.value = await api.request("attachment:failures"); }
  catch { error.value = "Не удалось загрузить историю передач."; }
  finally { busy.value = false; }
}

onMounted(() => { if (props.control === "folder") void loadFolder(); });
</script>

<template>
  <div class="grid min-w-0 max-w-full gap-2">
    <form v-if="control === 'folder'" class="flex flex-wrap gap-2" @submit.prevent="askToSave">
      <UiInput v-model="directory" aria-label="Полный путь к папке" placeholder="Путь к папке" class="folder-input" />
      <UiButton class="attachment-button attachment-button--apply" label="Применить" :disabled="busy || directory.trim() === saved" @click="askToSave" />
      <ConfirmAction :open="confirming" title="Папка входящих файлов"
        :message="directory.trim() ? 'Сохранять дополнительные копии новых вложений в эту папку?\n' + directory.trim() : 'Отключить сохранение дополнительных копий?'"
        @decision="confirmSave" />
    </form>
    <template v-else>
      <UiButton class="attachment-button justify-self-end" :label="historyOpen ? 'Обновить список' : 'Показать историю'" :disabled="busy" @click="showHistory" />
      <p v-if="historyOpen && !busy && !failures.length && !error" class="text-xs text-on-surface-variant">Неудачных передач пока нет.</p>
      <ul v-if="historyOpen && failures.length" class="grid max-h-64 gap-2 overflow-auto text-xs">
        <li v-for="(item, index) in failures" :key="index" class="rounded-lg border border-(--menu-border) px-3 py-2 wrap-anywhere">
          <strong>{{ item.fileName }}</strong>
          <p>{{ item.reason }}</p>
          <p class="text-on-surface-variant">{{ item.direction === "upload" ? "Отправка" : "Приём" }} · {{ names.label(item.deviceId) }} · {{ new Date(item.at).toLocaleString() }}</p>
        </li>
      </ul>
    </template>
    <p v-if="error || status" role="status" class="text-xs" :class="error ? 'text-error' : 'text-on-surface-variant'">{{ error || status }}</p>
  </div>
</template>

<style scoped>
.folder-input {
  flex: 1 1 12rem;
  min-width: 0;
  max-width: none;
  background: var(--color-surface-container-high);
  color: var(--color-on-surface);
}

.folder-input::placeholder {
  color: var(--color-on-surface-variant);
  opacity: 1;
}

.attachment-button {
  --color-surface-container-lowest: var(--color-surface-container-high);
}

.attachment-button--apply:not(:disabled) {
  --color-surface-container-lowest: color-mix(in srgb, var(--color-accent) 18%, var(--color-surface-container-high));
}

.attachment-button:hover:not(:disabled) {
  --color-surface-container-lowest: color-mix(in srgb, var(--color-accent) 24%, var(--color-surface-container-high));
}

.attachment-button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.attachment-button:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>