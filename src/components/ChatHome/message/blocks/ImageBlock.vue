<!-- src/components/ChatHome/message/blocks/ImageBlock.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { fileUrl } from "@/api/files";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton.vue";
import {api} from "@/api/client";
import type { ImageContent, VideoContent } from "@/types/message";
import { useModalStore } from "@/stores/appModal";
import { useMessagesStore } from "@/stores/messages";
import { useNodeStore } from "@/stores/node";
import { Maximize2 } from "lucide-vue-next";

const props = defineProps<{
  block: ImageContent;
  thumbnail?: boolean;
}>();

const modal = useModalStore();
const messagesStore = useMessagesStore();
const nodeStore = useNodeStore();

const source = computed(() => props.block.fileId ? fileUrl(props.block.fileId) : props.block.url);
const failed = ref(false);
const recovering = ref(false);
const loaded = ref(false);
const cacheVersion = ref(0);
const imageUrl = computed(() => {
  if (!cacheVersion.value) return source.value;
  const url = new URL(source.value, window.location.href);
  url.searchParams.set("retry", String(cacheVersion.value));
  return url.href;
});
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let tries = 0;
let automaticAttempt = false;
let recoveryId = 0;

watch(source, () => {
  recoveryId++;
  clearTimeout(retryTimer);
  failed.value = false;
  recovering.value = false;
  loaded.value = false;
  cacheVersion.value = 0;
  tries = 0;
  automaticAttempt = false;
}, { flush: "sync" });

function retryImage() {
  clearTimeout(retryTimer);
  failed.value = false;
  loaded.value = false;
  cacheVersion.value++;
}

const retryOnReconnect = api.onOpen(() => {
  if (!failed.value || recovering.value) return;
  automaticAttempt = false;
  retryImage();
});
const stopTransfer = api.on("file:transfer", ({ fileId, type, status }) => {
  if (type !== "download" || status !== "completed" || fileId !== props.block.fileId || loaded.value) return;
  recoveryId++;
  retryImage();
});

onBeforeUnmount(() => {
  recoveryId++;
  retryOnReconnect();
  stopTransfer();
  clearTimeout(retryTimer);
});

function onImageLoad() {
  recoveryId++;
  clearTimeout(retryTimer);
  loaded.value = true;
  recovering.value = false;
  failed.value = false;
}

async function recover() {
  if (recovering.value || !props.block.fileId) return;
  const requestId = ++recoveryId;
  automaticAttempt = true;
  recovering.value = true;
  failed.value = false;
  tries = 0;
  try {
    const result = await api.request("file:recover", { fileId: props.block.fileId });
    if (requestId !== recoveryId) return;
    if (!result.requested) throw new Error("Нет подключённых устройств");
    retryTimer = setTimeout(retryImage, 900);
  } catch {
    if (requestId !== recoveryId) return;
    recovering.value = false;
    failed.value = true;
  }
}

function onImageError() {
  loaded.value = false;
  if (!automaticAttempt && props.block.fileId) {
    void recover();
    return;
  }
  if (recovering.value && ++tries < 5) {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(retryImage, 1200);
    return;
  }
  recovering.value = false;
  failed.value = true;
}

const openViewer = () => {
  const activeChatId = nodeStore.activeChatId;
  const currentMessages = messagesStore.messages.filter(
    (m) => !activeChatId || m.chatId === activeChatId,
  );

  const galleryItems: Array<{
    url: string;
    type: "image" | "video";
    title?: string;
    alt?: string;
  }> = [];

  for (const m of currentMessages) {
    if (!Array.isArray(m.content)) continue;
    for (const b of m.content) {
      if (b.type !== "image" && b.type !== "video") continue;
      const media = b as ImageContent | VideoContent;
      const url = media.fileId ? fileUrl(media.fileId) : media.url;
      if (!url) continue;
      const alt = media.type === "image" ? media.alt : undefined;
      galleryItems.push({
        url,
        type: media.type,
        title: media.type === "image" ? alt || "Изображение" : "Видео",
        alt,
      });
    }
  }

  let targetIndex = galleryItems.findIndex((it) => it.type === "image" && it.url === source.value);
  if (targetIndex === -1) {
    galleryItems.push({
      url: imageUrl.value,
      type: "image",
      title: props.block.alt || "Изображение",
      alt: props.block.alt,
    });
    targetIndex = galleryItems.length - 1;
  } else {
    galleryItems[targetIndex]!.url = imageUrl.value;
  }

  modal.open("image-modal", {
    items: galleryItems,
    currentIndex: targetIndex,
  });
};
</script>

<template>
  <div
    class="group/img relative overflow-hidden cursor-pointer" :class="thumbnail ? 'min-w-0 aspect-square' : 'max-w-[280px] sm:max-w-[340px]'"
    @click="loaded && openViewer()"
  >
    <LoadingSkeleton
      v-if="!loaded && !failed"
      :label="recovering ? 'Запрашиваем изображение…' : 'Загружаем изображение…'"
      variant="image"
      :class="thumbnail ? 'w-full' : 'w-[min(65vw,280px)] sm:w-[340px]'"
    />
    <img
      v-if="!failed"
      :key="imageUrl"
      :class="[thumbnail ? 'h-full' : 'h-auto max-h-[340px]', { 'absolute inset-0 opacity-0': !loaded }]"
      :src="imageUrl"
      @load="onImageLoad"
      @error="onImageError"
      :alt="block.alt || 'Изображение'"
      class="w-full object-cover block transition-transform duration-200 group-hover/img:scale-[1.02]"
      loading="lazy"
      decoding="async"
    />

    <div v-if="failed" class="relative z-10 space-y-2 bg-(--menu-bg) p-3 text-sm" :class="{ 'h-full overflow-auto': thumbnail }">
      <p role="status">Изображение недоступно</p>
      <p v-if="failed && block.alt" class="break-all text-xs text-on-surface-variant">{{block.alt}}</p>
      <p v-if="failed && block.fileId" class="text-xs text-(--menu-text-muted)">Для восстановления нужна копия на подключённом устройстве.</p>
      <button v-if="failed && block.fileId" type="button" class="text-accent underline" @click.stop="recover">Запросить ещё раз</button>
    </div>
    <!-- Наложение иконки зума при наведении -->
    <div
      v-if="loaded"
      class="absolute inset-0 bg-black/25 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[2px]"
    >
      <div
        class="size-9 rounded-full bg-black/60 border border-white/20 text-white flex items-center justify-center shadow-lg"
      >
        <Maximize2 class="w-4 h-4" />
      </div>
    </div>
  </div>
</template>
