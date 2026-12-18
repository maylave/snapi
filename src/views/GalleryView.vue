<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { ArrowLeft, ChevronLeft, ChevronRight, File, Image, Music2, Play, X } from "lucide-vue-next";
import DesktopNavigation from "@/components/ChatHome/layout/DesktopNavigation.vue";
import { api } from "@/api/client";
import AttachmentDownload from "@/components/ui/AttachmentDownload.vue";
import { fileUrl } from "@/api/files";
import type { StorageCategory, StorageEntry } from "@/api/protocol";

type GalleryCategory = Exclude<StorageCategory, "messages">;
const tabs = [
  { id: "images", label: "Фото", icon: Image },
  { id: "videos", label: "Видео", icon: Play },
  { id: "audio", label: "Аудио", icon: Music2 },
  { id: "files", label: "Файлы", icon: File },
] as const;
const category = ref<GalleryCategory>("images");
const items = ref<StorageEntry[]>([]);
const busy = ref(false);
const hasMore = ref(false);
const error = ref("");
const previewError = ref(false);
const selectedId = ref<string>();
const selectedIndex = computed(() => items.value.findIndex(item => item.id === selectedId.value));
const selected = computed(() => items.value[selectedIndex.value]);
const activeTab = computed(() => tabs.find(tab => tab.id === category.value)!);
const dialog = ref<HTMLDialogElement>();
let requestId = 0;
let offset = 0;

async function load(append = false) {
  if (append && busy.value) return;
  const request = ++requestId;
  busy.value = true;
  error.value = "";
  if (!append) {
    items.value = [];
    offset = 0;
    hasMore.value = false;
  }
  try {
    const page = await api.request("storage:list", { category: category.value, offset }, 30_000);
    if (request !== requestId) return;
    const known = new Set(items.value.map(item => item.id));
    items.value.push(...page.items.filter(item => !known.has(item.id)));
    offset += page.items.length;
    hasMore.value = page.hasMore;
  } catch (reason) {
    if (request !== requestId) return;
    const message = reason instanceof Error ? reason.message : "";
    error.value = /неизвестное действие.*storage:list/i.test(message)
      ? "Обновите локальный сервер Snapi, чтобы открыть галерею."
      : "Не удалось загрузить вложения. Проверьте подключение к локальному серверу.";
  } finally {
    if (request === requestId) busy.value = false;
  }
}

function chooseCategory(next: GalleryCategory) {
  if (category.value === next) return;
  category.value = next;
  void load();
}

async function openPreview(item: StorageEntry) {
  previewError.value = false;
  selectedId.value = item.id;
  await nextTick();
  if (!dialog.value?.open && selected.value) dialog.value?.showModal();
}
function movePreview(delta: number) {
  const item = items.value[selectedIndex.value + delta];
  if (item) void openPreview(item);
}
function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + " Б";
  const exponent = Math.min(3, Math.floor(Math.log(bytes) / Math.log(1024)));
  return new Intl.NumberFormat("ru", { maximumFractionDigits: 1 }).format(bytes / 1024 ** exponent) +
    " " + ["Б", "КиБ", "МиБ", "ГиБ"][exponent];
}
onMounted(() => void load());
</script>

<template>
  <div class="gallery">
    <DesktopNavigation />
    <main class="gallery-scroll">
      <div class="gallery-content">
        <header class="gallery-header">
          <RouterLink class="gallery-back" :to="{ name: 'home' }" aria-label="Назад к чатам">
            <ArrowLeft :size="20" />
          </RouterLink>
          <h1>Галерея</h1>
        </header>

        <nav class="gallery-tabs" aria-label="Тип вложений">
          <button v-for="tab in tabs" :key="tab.id" type="button" :aria-pressed="category === tab.id"
            @click="chooseCategory(tab.id)">
            <component :is="tab.icon" :size="17" aria-hidden="true" />{{ tab.label }}
          </button>
        </nav>

        <p v-if="busy && !items.length" class="gallery-status" role="status">Загружаем вложения…</p>
        <div v-if="error" class="gallery-status" role="status">
          <p>{{ error }}</p>
          <button type="button" class="gallery-more" @click="load(items.length > 0)">Повторить</button>
        </div>
        <p v-else-if="!busy && !items.length" class="gallery-status">В этой категории пока нет сохранённых вложений.</p>

        <ul v-if="items.length" class="gallery-grid" :class="{ 'gallery-grid--list': category === 'files' || category === 'audio' }">
          <li v-for="item in items" :key="item.id">
            <button type="button" class="gallery-card" :title="item.label" @click="openPreview(item)">
              <div class="gallery-art">
                <img v-if="category === 'images'" :src="fileUrl(item.id)" loading="lazy" decoding="async" alt="" />
                <component v-else :is="activeTab.icon" :size="26" aria-hidden="true" />
              </div>
              <span class="gallery-item-info">
                <span class="gallery-name">{{ item.label }}</span>
                <span class="gallery-meta">{{ formatSize(item.bytes) }}</span>
              </span>
            </button>
          </li>
        </ul>
        <button v-if="hasMore && !error" type="button" class="gallery-more" :disabled="busy" @click="load(true)">
          {{ busy ? "Загрузка…" : "Показать ещё" }}
        </button>
      </div>
    </main>

    <dialog ref="dialog" class="gallery-dialog" aria-label="Просмотр вложения" @close="selectedId = undefined">
      <template v-if="selected">
        <header>
          <h2 :title="selected.label">{{ selected.label }}</h2>
          <button type="button" aria-label="Закрыть просмотр" autofocus @click="dialog?.close()"><X :size="20" /></button>
        </header>
        <div class="gallery-preview">
          <img v-if="category === 'images' && !previewError" :key="selected.id" :src="fileUrl(selected.id)"
            :alt="selected.label" @error="previewError = true" />
          <video v-else-if="category === 'videos' && !previewError" :key="selected.id"
            :src="fileUrl(selected.id)" controls playsinline preload="metadata" @error="previewError = true" />
          <audio v-else-if="category === 'audio' && !previewError" :key="selected.id"
            :src="fileUrl(selected.id)" controls preload="metadata" @error="previewError = true" />
          <p v-else-if="previewError" role="status">Предпросмотр недоступен. Файл можно скачать.</p>
          <File v-else :size="44" aria-hidden="true" />
        </div>
        <footer>
          <button type="button" :disabled="selectedIndex <= 0" aria-label="Предыдущий файл" @click="movePreview(-1)"><ChevronLeft :size="20" /></button>
          <AttachmentDownload class="gallery-download" :url="fileUrl(selected.id)" :name="selected.label" show-label />
          <button type="button" :disabled="selectedIndex >= items.length - 1" aria-label="Следующий файл" @click="movePreview(1)"><ChevronRight :size="20" /></button>
        </footer>
      </template>
    </dialog>
  </div>
</template>

<style scoped>
.gallery {
  display: flex;
  height: var(--snapi-viewport-height, 100dvh);
  color: var(--color-on-surface);
  background: var(--color-background);
}
.gallery-scroll { flex: 1; min-width: 0; overflow: auto; overscroll-behavior: contain; }
.gallery-content { max-width: 72rem; margin-inline: auto; padding: max(1rem, env(safe-area-inset-top)) clamp(.75rem, 3vw, 2rem) max(1.5rem, env(safe-area-inset-bottom)); }
.gallery-header { display: flex; align-items: center; gap: .75rem; margin-bottom: 1rem; }
.gallery-header h1 { font-size: clamp(1.3rem, 3vw, 1.8rem); font-weight: 650; }
.gallery-back, .gallery-dialog button { display: grid; width: 40px; height: 40px; place-items: center; border-radius: .65rem; }
.gallery-tabs { display: flex; gap: .35rem; flex-wrap: wrap; margin-bottom: 1rem; }
.gallery-tabs button, .gallery-more, .gallery-dialog .gallery-download {
  width: auto;
  display: inline-flex; align-items: center; gap: .4rem; min-height: 40px;
  padding: .35rem .7rem; border: 1px solid var(--menu-border); border-radius: .7rem;
  background: var(--color-surface-container);
}
.gallery-tabs button[aria-pressed="true"] { border-color: var(--color-accent); background: color-mix(in srgb, var(--color-accent) 15%, var(--color-surface-container)); }
.gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr)); gap: .65rem; }
.gallery-grid--list { grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr)); }
.gallery-card {
  display: flex; width: 100%; height: 100%; min-width: 0; flex-direction: column;
  text-align: start; border: 1px solid var(--menu-border); border-radius: .85rem;
  background: var(--color-surface-container); overflow: clip;
}
.gallery-card:hover, .gallery-back:hover, .gallery-dialog button:hover:not(:disabled) { background: var(--menu-hover); }
.gallery-art {
  display: grid; width: 100%; aspect-ratio: 4 / 3; place-items: center; overflow: hidden;
  color: var(--color-accent); background: var(--color-surface-container-high);
}
.gallery-art img { width: 100%; height: 100%; min-height: 0; object-fit: cover; }
.gallery-grid--list .gallery-card { flex-direction: row; align-items: center; padding: .35rem; }
.gallery-grid--list .gallery-art { width: 42px; height: 42px; flex-shrink: 0; border-radius: .55rem; }
.gallery-item-info { display: grid; width: 100%; min-width: 0; padding: .45rem .6rem; }
.gallery-name { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: .85rem; }
.gallery-meta, .gallery-status { color: var(--color-on-surface-variant); font-size: .75rem; }
.gallery-status { padding: 1.25rem 0; }
.gallery-more { margin-top: .75rem; }
.gallery-dialog {
  position: fixed; inset: 0; width: min(96vw, 52rem); max-height: 90dvh; margin: auto;
  overflow: auto; color: var(--color-on-surface); background: var(--color-surface-container);
  border: 1px solid var(--menu-border); border-radius: 1rem; box-shadow: var(--menu-shadow);
}
.gallery-dialog::backdrop { background: rgb(0 0 0 / 65%); }
.gallery-dialog header, .gallery-dialog footer { display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding: .55rem .75rem; }
.gallery-dialog h2 { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: .9rem; }
.gallery-dialog button { flex-shrink: 0; }
.gallery-dialog button:disabled { opacity: .35; }
.gallery-preview { display: grid; place-items: center; min-height: 7rem; padding: .5rem; background: var(--color-background); }
.gallery-preview :is(img, video) { max-width: 100%; max-height: 65dvh; object-fit: contain; }
.gallery-preview audio { width: min(100%, 36rem); }
</style>
