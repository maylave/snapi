<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ArrowLeft, AudioLines, ChevronRight, File, Image, MessageSquare, RefreshCw, Video } from "lucide-vue-next";
import { api } from "@/api/client";
import { fileUrl } from "@/api/files";
import type { StorageCategory, StorageEntry, StorageSnapshot } from "@/api/protocol";
import UiButton from "@/components/ui/UiButton.vue";
import UiNumberInput from "@/components/ui/UiNumberInput.vue";
import UiToggle from "@/components/ui/UiToggle.vue";
import ConfirmAction from "@/components/ui/ConfirmAction.vue";

const categories = [
  { id: "images", label: "Фото", color: "var(--color-accent)", icon: Image },
  { id: "videos", label: "Видео", color: "#b28eff", icon: Video },
  { id: "audio", label: "Аудио", color: "#64d7bb", icon: AudioLines },
  { id: "files", label: "Файлы", color: "#e5ad68", icon: File },
  { id: "messages", label: "Сообщения", color: "#7fb2f5", icon: MessageSquare },
] as const;
const mib = 1024 ** 2;
const stats = ref<StorageSnapshot>();
const busy = ref(false);
const enabled = ref(false);
const limitMiB = ref(1024);
const error = ref("");
const confirmation = ref<StorageCategory>();
const opened = ref<StorageCategory>();
const openedCategory = computed(() => categories.find(category => category.id === opened.value));
const entries = ref<StorageEntry[]>([]);
const selected = ref<string[]>([]);
const hasMore = ref(false);
const listing = ref(false);
const listError = ref("");
const listStatus = ref("");
const confirmSelection = ref(false);
let listRequest = 0;
let nextOffset = 0;

async function loadEntries(category: StorageCategory, append = false) {
  const request = ++listRequest;
  listing.value = true;
  listError.value = "";
  if (!append) {
    entries.value = [];
    selected.value = [];
    hasMore.value = false;
    nextOffset = 0;
  }
  try {
    const page = await api.request("storage:list", { category, offset: nextOffset }, 30_000);
    if (request !== listRequest) return;
    if (append) {
      const known = new Set(entries.value.map(item => item.id));
      entries.value.push(...page.items.filter(item => !known.has(item.id)));
    } else entries.value = page.items;
    nextOffset += page.items.length;
    hasMore.value = page.hasMore;
  } catch (reason) {
    if (request === listRequest) listError.value = reason instanceof Error ? reason.message : "Не удалось открыть список.";
  } finally {
    if (request === listRequest) listing.value = false;
  }
}

function openCategory(category: StorageCategory) {
  opened.value = category;
  listStatus.value = "";
  void loadEntries(category);
}
function closeCategory() {
  listRequest++;
  listing.value = false;
  opened.value = undefined;
  selected.value = [];
  void refresh();
}

async function deleteSelected(approved: boolean) {
  confirmSelection.value = false;
  const category = opened.value;
  if (!approved || !category || !selected.value.length || busy.value) return;
  const ids = [...selected.value];
  busy.value = true;
  listError.value = "";
  listStatus.value = "";
  try {
    const outcome = await api.request("storage:delete", { category, ids }, 120_000);
    listStatus.value = "Удалено: " + outcome.deleted + (outcome.failed ? ". Не удалось очистить: " + outcome.failed : ".");
    await loadEntries(category);
    stats.value = await api.request("storage:stats", undefined, 30_000);
  } catch (reason) {
    listError.value = reason instanceof Error ? reason.message : "Не удалось удалить выбранное.";
  } finally {
    busy.value = false;
  }
}

const denominator = computed(() => Math.max(1, stats.value?.totalBytes ?? 0, stats.value?.limitBytes ?? 0));
const preparedLimit = computed(() => enabled.value ? Math.round(limitMiB.value) * mib : null);
const confirmMessage = computed(() => confirmation.value === "messages"
  ? "Удалить локальную историю текущего профиля? Сообщения могут появиться снова после синхронизации с другим устройством."
  : "Удалить локальные копии этой категории? Сообщения останутся в чатах. Вложение можно будет получить снова, если оно доступно на другом устройстве.");

function formatBytes(bytes: number) {
  if (!bytes) return "0 Б";
  const exponent = Math.min(3, Math.floor(Math.log(bytes) / Math.log(1024)));
  return new Intl.NumberFormat("ru", { maximumFractionDigits: 1 }).format(bytes / 1024 ** exponent) +
    " " + ["Б", "КиБ", "МиБ", "ГиБ"][exponent];
}

async function run(action: () => Promise<StorageSnapshot>, resetForm = false) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    stats.value = await action();
    if (resetForm) {
      enabled.value = stats.value.limitBytes !== null;
      if (stats.value.limitBytes !== null) limitMiB.value = stats.value.limitBytes / mib;
    }
  } catch (reason) {
    const message = reason instanceof Error ? reason.message : "Не удалось обновить хранилище.";
    error.value = /неизвестное действие.*storage:/i.test(message)
      ? "Локальный сервер Snapi нужно обновить для работы с хранилищем."
      : message;
  } finally { busy.value = false; }
}

const refresh = () => run(() => api.request("storage:stats", undefined, 30_000), true);
const save = () => run(() => api.request("storage:limit", { limitBytes: preparedLimit.value }), true);
function clear(approved: boolean) {
  const category = confirmation.value;
  confirmation.value = undefined;
  if (approved && category) void run(() => api.request("storage:clear", { category }, 120_000));
}
let unsubscribe: (() => void) | undefined;
onMounted(() => {
  unsubscribe = api.onOpen(() => { if (!stats.value) void refresh(); });
  void refresh();
});
onBeforeUnmount(() => unsubscribe?.());
</script>

<template>
  <section class="grid gap-4 text-on-surface">
    <header v-if="!openedCategory" class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="text-base font-semibold">Хранилище профиля</h3>
      <button type="button" class="grid size-9 place-items-center rounded-lg hover:bg-white/10"
        aria-label="Обновить данные хранилища" :disabled="busy" @click="refresh"><RefreshCw :size="16" /></button>
    </header>

    <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
    <p v-if="busy && !stats" role="status" class="text-sm text-on-surface-variant">Считаем занятое место…</p>
    <template v-if="stats && !openedCategory">
      <div class="grid gap-3 rounded-xl border border-(--menu-border) bg-(--color-surface-container) p-4">
        <p class="text-2xl font-semibold tabular-nums">
          {{ formatBytes(stats.totalBytes) }}
          <span class="text-sm font-normal text-on-surface-variant">{{ stats.limitBytes === null ? "занято · без лимита" : "из " + formatBytes(stats.limitBytes) }}</span>
        </p>
        <div class="flex h-2.5 overflow-hidden rounded-full bg-(--color-surface-container-high)" aria-hidden="true">
          <div v-for="category in categories" :key="category.id" class="shrink-0"
            :style="{ width: stats.categories[category.id].bytes / denominator * 100 + '%', backgroundColor: category.color }" />
        </div>
        <p v-if="stats.limitBytes !== null && stats.totalBytes >= stats.limitBytes" class="text-sm text-error">
          Лимит исчерпан. Освободите место или увеличьте лимит.
        </p>
        <p class="text-xs text-on-surface-variant">Учитываются сообщения и вложения внутри Snapi. Копии, скачанные в другие папки, управляются через файловый менеджер.</p>
      </div>

      <div class="grid gap-3 rounded-xl border border-(--menu-border) bg-(--color-surface-container) p-4">
        <div class="flex items-center justify-between gap-3">
          <span class="text-sm font-medium">Ограничить размер хранилища</span>
          <UiToggle v-model="enabled" role="switch" aria-label="Ограничить размер хранилища" :aria-checked="enabled" />
        </div>
        <form class="flex flex-wrap items-center gap-2" @submit.prevent="save">
          <label v-if="enabled" class="flex items-center gap-2 text-sm text-on-surface-variant">
            <UiNumberInput v-model="limitMiB" :min="1" :max="1048576" aria-label="Лимит в МиБ" /> МиБ
          </label>
          <UiButton type="submit" label="Применить" :disabled="busy || preparedLimit === stats.limitBytes || (enabled && limitMiB < 1)" />
        </form>
      </div>

      <ul class="divide-y divide-(--menu-border) rounded-xl border border-(--menu-border) bg-(--color-surface-container)">
        <li v-for="category in categories" :key="category.id" class="flex flex-wrap items-center gap-2 p-2">
          <button type="button" class="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 text-start hover:bg-white/10"
            @click="openCategory(category.id)">
          <component :is="category.icon" :size="18" :style="{ color: category.color }" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <p class="text-sm font-medium">{{ category.label }}</p>
            <p class="text-xs tabular-nums text-on-surface-variant">{{ stats.categories[category.id].count }} · {{ formatBytes(stats.categories[category.id].bytes) }}</p>
          </div>
          <ChevronRight :size="16" class="shrink-0 text-on-surface-variant" aria-hidden="true" />
          </button>
          <UiButton label="Очистить" :aria-label="'Очистить: ' + category.label"
            :disabled="busy || stats.categories[category.id].count === 0" @click="confirmation = category.id" />
        </li>
      </ul>
    </template>
    <template v-if="openedCategory">
      <header class="flex flex-wrap items-center gap-2">
        <button type="button" class="grid size-9 place-items-center rounded-lg hover:bg-white/10"
          :disabled="busy" aria-label="Назад к хранилищу" @click="closeCategory"><ArrowLeft :size="18" /></button>
        <h3 class="min-w-0 flex-1 text-base font-semibold">{{ openedCategory.label }}</h3>
        <UiButton label="Удалить выбранное" :disabled="!selected.length || busy || listing" @click="confirmSelection = true" />
      </header>
      <p v-if="selected.length" class="text-xs text-on-surface-variant">Выбрано: {{ selected.length }}</p>
      <p v-if="listStatus" role="status" class="text-sm text-on-surface-variant">{{ listStatus }}</p>
      <p v-if="listError" role="alert" class="text-sm text-error">{{ listError }}</p>
      <p v-if="listing && !entries.length" role="status" class="text-sm text-on-surface-variant">Загружаем список…</p>
      <p v-else-if="!entries.length && !listError" class="text-sm text-on-surface-variant">В этой категории пока пусто.</p>
      <ul v-if="entries.length" class="divide-y divide-(--menu-border) rounded-xl border border-(--menu-border) bg-(--color-surface-container)">
        <li v-for="item in entries" :key="item.id">
          <label class="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-white/5">
            <input v-model="selected" type="checkbox" class="size-4 shrink-0 accent-(--color-accent)"
              :value="item.id" :disabled="busy || (selected.length >= 100 && !selected.includes(item.id))" />
            <img v-if="openedCategory.id === 'images'" :src="fileUrl(item.id)" alt=""
              class="size-9 shrink-0 rounded-md bg-(--color-surface-container-high) object-cover" loading="lazy" />
            <component v-else :is="openedCategory.icon" :size="17" class="shrink-0 text-on-surface-variant" aria-hidden="true" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm" :title="item.label">{{ item.label }}</p>
              <p class="truncate text-xs text-on-surface-variant">
                <template v-if="item.chat">{{ item.chat }} · </template>{{ formatBytes(item.bytes) }}
                <template v-if="item.at"> · {{ new Date(item.at).toLocaleDateString() }}</template>
              </p>
            </div>
          </label>
        </li>
      </ul>
      <div v-if="hasMore || listError" class="flex justify-center">
        <UiButton :label="listError ? 'Обновить список' : 'Показать ещё'" :disabled="busy || listing"
          @click="loadEntries(openedCategory.id, !listError)" />
      </div>
      <ConfirmAction :open="confirmSelection" title="Удалить выбранное"
        :message="'Выбрано элементов: ' + selected.length + '. Будут удалены с этого устройства. Другие устройства могут вернуть данные при синхронизации.'"
        confirm-label="Удалить" cancel-label="Отмена" highlight="cancel" @decision="deleteSelected" />
    </template>
    <ConfirmAction :open="!!confirmation" title="Очистить хранилище" :message="confirmMessage"
      confirm-label="Очистить" cancel-label="Отмена" highlight="cancel" @decision="clear" />
  </section>
</template>
