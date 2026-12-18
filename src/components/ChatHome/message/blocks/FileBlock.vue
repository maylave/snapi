
<!-- src/components/ChatHome/message/blocks/FileBlock.vue -->

<script setup lang="ts">
import { ref, computed, onBeforeUnmount, watch } from "vue";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton.vue";
import { useDownload } from "@/composables/useDownload";
import { isTauri } from "@tauri-apps/api/core";

import {
  FileText,
  FolderOpen,
  FileCode2,
  Download,
  Check,
  X,
  LoaderCircle,
  AlertCircle
} from "lucide-vue-next";

import { api } from "@/api/client";
import { attachmentDownloadUrl, attachmentFileName, fileUrl } from "@/api/files";
import { getChatFileViewer } from "@/config/chatFileViewers";
import { useModalStore } from "@/stores/appModal";
import type { Message } from "@/types/message";

type FileBlockType = Extract<
  Message["content"][number],
  { type: "file" }
>;

const props = defineProps<{
  block: FileBlockType;
  onSaveText?: (text: string) => Promise<void>;
}>();

const modal = useModalStore();
const viewer = computed(() => getChatFileViewer(props.block.name));
const previewing = ref(false);
const previewError = ref("");
let previewController: AbortController | undefined;

async function requestAttachment(
  url: string,
  fileId: string | undefined,
  signal: AbortSignal,
  method = "GET",
) {
  const request = () => fetch(url, { method, signal, cache: "no-store" });
  let response = await request();
  if (response.status !== 404 || !fileId) return response;

  const result = await api.request("file:recover", { fileId });
  for (let attempt = 0; result.requested && attempt < 8 && response.status === 404; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 500));
    signal.throwIfAborted();
    await response.body?.cancel();
    response = await request();
  }
  return response;
}

async function openFile() {
  const { fileId, url, name } = props.block;
  const openViewer = viewer.value;
  const onSaveText = props.onSaveText;
  if (!openViewer) return saved.value ? reveal() : downloadFile();
  if (!url || previewing.value) return;

  const request = new AbortController();
  previewController = request;
  previewing.value = true;
  previewError.value = "";
  const previousModal = modal.activeId;

  try {
    const response = await requestAttachment(
      attachmentDownloadUrl(fileId ? fileUrl(fileId) : url), fileId, request.signal,
    );
    if (!response.ok) throw new Error("Не удалось получить файл для просмотра");
    const { id, payload } = await openViewer.open(response, name);
    if (!request.signal.aborted && modal.activeId === previousModal) modal.open(id, { ...payload, onSaveText });
  } catch (error) {
    if (!request.signal.aborted) {
      previewError.value = error instanceof Error ? error.message : "Не удалось открыть файл";
    }
  } finally {
    previewing.value = false;
    previewController = undefined;
  }
}

// ========================================
// DOWNLOAD STATE
// ========================================

type DownloadState =
  | "idle"
  | "downloading"
  | "success"
  | "queued"
  | "canceled"
  | "error";

const state = ref<DownloadState>("idle");
const downloadError = ref("");
const source = computed(() => props.block.fileId ? fileUrl(props.block.fileId) : props.block.url);
const { saved, error: revealError, label, reveal, save } = useDownload(() => source.value);
const actionLabel = computed(() => isDownloading.value ? "Отменить скачивание"
  : saved.value ? label : state.value === "error" ? "Повторить скачивание" : "Скачать файл");

const progress = ref(0);
const receivedBytes = ref(0);
const totalBytes = ref(0);

let controller: AbortController | null = null;
let resetTimer: ReturnType<typeof setTimeout> | null = null;

// ========================================
// COMPUTED
// ========================================

const isDownloading = computed(
  () => state.value === "downloading"
);

const hasProgress = computed(
  () => totalBytes.value > 0
);

const circumference = 2 * Math.PI * 16;

const dashOffset = computed(
  () => circumference * (1 - progress.value / 100)
);

// ========================================
// FORMAT FILE SIZE
// ========================================

const formatBytes = (bytes: number): string => {
  if (bytes <= 0) return "0 Б";

  const units = ["Б", "КБ", "МБ", "ГБ", "ТБ"];

  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );

  const value = bytes / Math.pow(1024, index);

  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
};

// ========================================
// STATUS TEXT
// ========================================

const statusText = computed(() => {
  switch (state.value) {

    case "downloading":
      return hasProgress.value
        ? `${formatBytes(receivedBytes.value)} / ${formatBytes(totalBytes.value)}`
        : `Получено ${formatBytes(receivedBytes.value)}`;

    case "success":
      return saved.value ? label : "Файл получен";
    case "queued":
      return "Запрос на скачивание передан Android";
    case "canceled":
      return "Скачивание отменено";

    case "error":
      return downloadError.value || "Ошибка скачивания";

    default:
      if (saved.value) return label;
      return [viewer.value?.label.toUpperCase(), props.block.size].filter(Boolean).join(" · ") || "Файл";
  }
});

// ========================================
// RESET
// ========================================

const resetState = (): void => {
  state.value = "idle";
  progress.value = 0;
  receivedBytes.value = 0;
  totalBytes.value = 0;
};

// ========================================
// DOWNLOAD FILE
// ========================================

const downloadFile = async (): Promise<void> => {

  if (!props.block.url || isDownloading.value) {
    return;
  }

  if (resetTimer) {
    clearTimeout(resetTimer);
    resetTimer = null;
  }

  resetState();
  downloadError.value = "";
  revealError.value = "";
  previewError.value = "";
  const fileId = props.block.fileId;
  const url = attachmentDownloadUrl(fileId ? fileUrl(fileId) : props.block.url);

  const useNativeDownload = isTauri() && /Android/i.test(navigator.userAgent);

  state.value = "downloading";

  const currentController = new AbortController();
  controller = currentController;

  try {

    const response = await requestAttachment(
      url, fileId, currentController.signal, useNativeDownload && fileId ? "HEAD" : "GET",
    );
    currentController.signal.throwIfAborted();
    if (!response.ok) {
      if (response.status === 404) downloadError.value = "Нет копии файла. Попросите отправить его заново";
      throw new Error(`HTTP ${response.status}`);
    }

    if (useNativeDownload) {
      await response.body?.cancel();
      if (currentController.signal.aborted) return;
      const link = document.createElement("a");
      link.href = url;
      link.download = attachmentFileName(response, props.block.name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      state.value = "queued";
      resetTimer = setTimeout(resetState, 3000);
      return;
    }

    // Размер файла

    totalBytes.value =
      Number(response.headers.get("Content-Length")) || 0;

    // Чтение потока

    const reader = response.body?.getReader();

    if (!reader) {
      throw new Error("Поток загрузки недоступен");
    }

    const chunks: Uint8Array<ArrayBuffer>[] = [];

    while (true) {

      const { done, value } = await reader.read();

      if (done) break;

      if (!value) continue;

      chunks.push(new Uint8Array(value));

      receivedBytes.value += value.byteLength;

      if (totalBytes.value > 0) {

        progress.value = Math.min(
          99,
          Math.floor(
            receivedBytes.value /
            totalBytes.value * 100
          )
        );

      }
    }

    if (currentController.signal.aborted) {
      return;
    }

    // Создание файла

    const blob = new Blob(chunks, {
      type:
        response.headers.get("Content-Type") ||
        "application/octet-stream"
    });

    const name = attachmentFileName(response, props.block.name);
    await save(blob, name, currentController.signal);
    if (currentController.signal.aborted) return;
    progress.value = 100;
    state.value = "success";

    resetTimer = setTimeout(resetState, 3000);

  } catch (error) {

    if (currentController.signal.aborted) {
      return;
    }

    console.error("Download error:", error);
    if (!downloadError.value && typeof error === "string") downloadError.value = error;

    state.value = "error";


  } finally {

    if (controller === currentController) {
      controller = null;
    }

  }
};

// ========================================
// CANCEL DOWNLOAD
// ========================================

const cancelDownload = (): void => {

  controller?.abort();
  controller = null;

  resetState();
};

// ========================================
// CLEANUP
// ========================================

watch(source, () => {
  cancelDownload();
  previewController?.abort();
  previewError.value = "";
  if (resetTimer) clearTimeout(resetTimer);
});

onBeforeUnmount(() => {
  previewController?.abort();

  controller?.abort();

  if (resetTimer) {
    clearTimeout(resetTimer);
  }

});
</script>

<template>

  <div
    class="
      file-card group relative
      flex items-center gap-3 overflow-hidden

      motion-reduce:transition-none
    "

  >

    <!-- FILE ICON -->

    <button
      type="button"
      :disabled="!block.url || isDownloading || previewing"
      :aria-label="viewer ? `Открыть ${block.name}` : saved ? label : `Скачать ${block.name}`"
      class="
        flex size-10 shrink-0
        items-center justify-center
        rounded-xl
        bg-sky-500/20 text-sky-400
        cursor-pointer
        transition-all duration-200
        hover:bg-sky-500/30
        active:scale-90
        disabled:cursor-default
        motion-reduce:transition-none
      "
      @click.stop="openFile"
    >
      <component :is="viewer ? FileCode2 : FileText" class="file-card-icon size-5" />
    </button>

    <!-- FILE INFORMATION -->

    <button
      type="button"
      :disabled="!block.url || isDownloading || previewing"
      class="
        flex min-w-0 flex-1 flex-col
        gap-1 text-left
        cursor-pointer
        disabled:cursor-default
      "
      @click.stop="openFile"
    >

      <span
        class="
          truncate text-xs font-medium
          text-on-surface
        "
      >
        {{ block.name }}
      </span>

      <LoadingSkeleton
        v-if="isDownloading && receivedBytes === 0"
        label="Загружаем файл…"
        variant="file"
      />
      <span
        v-else
        aria-live="polite"
        class="
          truncate text-[10px]
          transition-colors duration-300
        "
        :class="{
          'text-on-surface-variant opacity-60':
            state === 'idle',

          'text-sky-400':
            state === 'downloading',

          'text-green-400':
            state === 'success',

          'text-red-400':
            state === 'error'
        }"
      >
        {{ previewing ? 'Открываем файл…' : revealError || previewError || statusText }}
      </span>

    </button>

    <!-- DOWNLOAD BUTTON -->

    <button
      type="button"
      :disabled="!block.url"
      :title="actionLabel"
      class="
        relative
        flex size-10 shrink-0
        items-center justify-center
        rounded-full
        cursor-pointer
        text-on-surface-variant
        transition-all duration-200
        hover:bg-white/10
        active:scale-90
        disabled:opacity-40
        motion-reduce:transition-none
      "
      :aria-label="actionLabel"
      @click.stop="isDownloading ? cancelDownload() : saved ? reveal() : downloadFile()"
    >

      <Transition
        mode="out-in"
        enter-active-class="transition-all duration-200 motion-reduce:transition-none"
        enter-from-class="opacity-0 scale-50"
        enter-to-class="opacity-100 scale-100"
        leave-active-class="transition-all duration-150 motion-reduce:transition-none"
        leave-from-class="opacity-100 scale-100"
        leave-to-class="opacity-0 scale-50"
      >

        <FolderOpen v-if="saved && !isDownloading" key="folder" :size="19" class="text-sky-400" />
        <Download
          v-else-if="state === 'idle' || state === 'canceled'"
          key="idle"
          class="
            size-[18px]
            opacity-60
            group-hover:opacity-100
          "
        />

        <!-- DOWNLOADING -->

        <div
          v-else-if="isDownloading"
          key="downloading"
          class="
            group/progress relative
            flex size-10
            items-center justify-center
          "
        >

          <!-- REAL PROGRESS -->

          <svg
            v-if="hasProgress"
            class="absolute inset-0 size-full -rotate-90"
            viewBox="0 0 40 40"
          >

            <!-- BACKGROUND CIRCLE -->

            <circle
              cx="20"
              cy="20"
              r="16"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              class="text-white/10"
            />

            <!-- PROGRESS CIRCLE -->

            <circle
              cx="20"
              cy="20"
              r="16"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              :stroke-dasharray="circumference"
              :stroke-dashoffset="dashOffset"
              class="
                text-sky-400
                transition-all duration-200
                ease-out
                motion-reduce:transition-none
              "
            />

          </svg>

          <!-- UNKNOWN FILE SIZE -->

          <LoaderCircle
            v-else
            class="
              absolute size-9
              animate-spin text-sky-400
              motion-reduce:animate-none
            "
          />

          <!-- PROGRESS PERCENT -->

          <span
            v-if="hasProgress"
            class="
              text-[9px] font-medium
              tabular-nums text-sky-400
              hidden sm:inline group-hover/progress:hidden
              group-focus-visible/progress:hidden
            "
          >
            {{ progress }}%
          </span>

          <!-- CANCEL ICON -->

          <X
            class="size-3.5 text-sky-400"
            :class="
              hasProgress
                ? 'sm:hidden group-hover/progress:block group-focus-visible/progress:block'
                : ''
            "
          />

        </div>

        <!-- SUCCESS -->

        <Check
          v-else-if="state === 'success' || state === 'queued'"
          :key="state"
          class="size-5"
          :class="state === 'success' ? 'text-green-400' : 'text-sky-400'"
          :stroke-width="2.5"
        />

        <!-- ERROR -->

        <AlertCircle
          v-else
          key="error"
          class="size-5 text-red-400"
        />

      </Transition>

    </button>

    <!-- BOTTOM PROGRESS BAR -->

    <div
      v-if="isDownloading"
      class="
        pointer-events-none
        absolute inset-x-0 bottom-0
        h-0.5 overflow-hidden
        bg-sky-400/10
      "
    >

      <div
        v-if="hasProgress"
        class="
          h-full rounded-full
          bg-sky-400
          transition-[width]
          duration-200 ease-out
          motion-reduce:transition-none
        "
        :style="{ width: `${progress}%` }"
      />

      <div
        v-else
        class="
          h-full w-full
          animate-pulse bg-sky-400/50
          motion-reduce:animate-none
        "
      />

    </div>

  </div>

</template>

<style scoped>
.file-card-icon {
  transition: transform 160ms ease;
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .file-card:hover .file-card-icon { transform: translateY(-2px); }
}

@media (prefers-reduced-motion: no-preference) {
  .file-card-confirmed { animation: file-received 500ms ease-out; }
}

@keyframes file-received {
  0% { box-shadow: inset 0 0 0 2px rgb(74 222 128 / 48%); }
  100% { box-shadow: inset 0 0 0 0 transparent; }
}
</style>
