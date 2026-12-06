<!-- src/components/ChatHome/message/blocks/ImageBlock.vue -->
<script setup lang="ts">
import { computed,onBeforeUnmount,ref,watch } from "vue";
import {api} from "@/api/client";
import type { Message } from "@/types/message";
import { useModalStore } from "@/stores/appModal";
import { useMessagesStore } from "@/stores/messages";
import { useNodeStore } from "@/stores/node";
import { Maximize2 } from "lucide-vue-next";

type ImageBlockType = Extract<Message["content"][number], { type: "image" }>;

const props = defineProps<{
  block: ImageBlockType;
}>();

const modal = useModalStore();
const messagesStore = useMessagesStore();
const nodeStore = useNodeStore();

const failed=ref(false);
const recovering=ref(false);
const cacheVersion=ref(0);
const imageUrl=computed(()=>cacheVersion.value ? props.block.url+(props.block.url.includes("?")?"&":"?")+"retry="+cacheVersion.value : props.block.url);
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let tries=0;
let automaticAttempt=false;

function resetRecovery(){
  clearTimeout(retryTimer);
  failed.value=false;
  recovering.value=false;
  cacheVersion.value=0;
  tries=0;
  automaticAttempt=false;
}
watch(()=>props.block.url,resetRecovery);
const retryOnReconnect = api.onOpen(() => {
  if (!failed.value || recovering.value) return;
  automaticAttempt = false;
  cacheVersion.value++;
});
onBeforeUnmount(() => {
  retryOnReconnect();
  clearTimeout(retryTimer);
});
function onImageLoad(){
  clearTimeout(retryTimer);
  recovering.value=false;
  failed.value=false;
}
async function recover(){
  if(recovering.value || !props.block.fileId)return;
  automaticAttempt=true;
  recovering.value=true;
  failed.value=false;
  tries=0;
  try {
    const result=await api.request("file:recover",{fileId:props.block.fileId});
    if(!result.requested)throw Error("Нет подключённых устройств");
    retryTimer=setTimeout(()=>cacheVersion.value++,900);
  } catch {
    recovering.value=false;
    failed.value=true;
  }
}
function onImageError(){
  if(!automaticAttempt && props.block.fileId){void recover();return}
  if(recovering.value && ++tries<5){
    retryTimer=setTimeout(()=>cacheVersion.value++,1200);
    return;
  }
  recovering.value=false;
  failed.value=true;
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
      if ((b as any).type === "image" && (b as any).url) {
        galleryItems.push({
          url: (b as any).url,
          type: "image",
          title: (b as any).alt || "Изображение",
          alt: (b as any).alt,
        });
      } else if ((b as any).type === "video" && (b as any).url) {
        galleryItems.push({
          url: (b as any).url,
          type: "video",
          title: "Видео",
        });
      }
    }
  }

  let targetIndex = galleryItems.findIndex((it) => it.url === props.block.url);
  if (targetIndex === -1) {
    galleryItems.push({
      url: props.block.url,
      type: "image",
      title: props.block.alt || "Изображение",
      alt: props.block.alt,
    });
    targetIndex = galleryItems.length - 1;
  }

  modal.open("image-modal", {
    items: galleryItems,
    currentIndex: targetIndex,
  });
};
</script>

<template>
  <div
    class="group/img relative overflow-hidden max-w-[280px] sm:max-w-[340px] cursor-pointer"
    @click="!failed && !recovering && openViewer()"
  >
    <img
      v-if="!failed"
      :src="imageUrl"
      @load="onImageLoad"
      @error="onImageError"
      :alt="block.alt || 'Изображение'"
      class="w-full h-auto object-cover max-h-[340px] block transition-transform duration-200 group-hover/img:scale-[1.02]"
      loading="lazy"
      decoding="async"
    />

    <div v-if="failed || recovering" class="relative z-10 space-y-2 bg-(--menu-bg) p-3 text-sm">
      <p role="status">{{ recovering ? "Запрашиваем изображение…" : "Изображение недоступно" }}</p>
      <p v-if="failed && block.alt" class="break-all text-xs text-on-surface-variant">{{block.alt}}</p>
      <p v-if="failed && block.fileId" class="text-xs text-(--menu-text-muted)">Для восстановления нужна копия на подключённом устройстве.</p>
      <button v-if="failed && block.fileId" type="button" class="text-accent underline" @click.stop="recover">Запросить ещё раз</button>
    </div>
    <!-- Наложение иконки зума при наведении -->
    <div
      v-if="!failed && !recovering"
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
