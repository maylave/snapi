<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { AudioLines, CheckSquare, ChevronUp, ChevronDown, Code2, FileText, Image, Link2, ListChecks, Play, Presentation, Smile, Table2 } from "lucide-vue-next";
import { useMessagesStore } from "@/stores/messages";
import { useModalStore } from "@/stores/appModal";
import { attachmentTypes, requestedAttachmentFilter, type AttachmentKind, type AttachmentPreview } from "./attachmentTypes";

import FilterMedia from "./FilterMedia.vue";

const props = defineProps<{ chatId: string }>();
const messages = useMessagesStore();
const modal = useModalStore();
const filter = ref<AttachmentKind | "all">("all");
const PAGE_SIZE = 12;
const page = ref(0);
const motion = ref<"media-forward" | "media-back" | "media-filter">("media-filter");
const loading = ref(false);
const error = ref("");
const kinds = new Map<string, string>(attachmentTypes);
const icons = { image: Image, video: Play, audio: AudioLines, file: FileText, link: Link2, code: Code2,
  table: Table2, checklist: CheckSquare, poll: ListChecks, canvas: Presentation, sticker: Smile };

const items = computed(() => {
  const result: AttachmentPreview[] = [];
  for (const message of [...messages.messages].reverse()) {
    if (message.chatId !== props.chatId) continue;
    message.content.forEach((block, index) => {
      const key = message.id + "/" + index;
      const base = { key, chatId: message.chatId, messageId: message.id };
      if (block.type === "text" && "text" in block && typeof block.text === "string") {
        for (const [position, match] of Array.from(block.text.matchAll(/(?:https?:\/\/|snapi:\/\/chat\/)[^\s<>"']+/gi)).entries()) {
          const url = match[0].replace(/[.,!?;)\]]+$/, "");
          result.push({ ...base, key: key + "/" + position, kind: "link", label: url, block: { type: "text", text: url }, url });
        }
        return;
      }
      if (!kinds.has(block.type) || block.type === "link") return;
      const kind = block.type as AttachmentKind;
      const fields = block as unknown as Record<string, unknown>;
      const name = [fields.name, fields.fileName, fields.title, fields.alt].find((value): value is string => typeof value === "string" && !!value);
      result.push({ ...base, kind, label: name ?? kinds.get(kind) ?? kind, block,
        ...(typeof fields.url === "string" ? { url: fields.url } : {}) });
    });
  }
  return result;
});
const filtered = computed(() => filter.value === "all" ? items.value : items.value.filter(item => item.kind === filter.value));
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
const visibleItems = computed(() => filtered.value.slice(page.value * PAGE_SIZE, (page.value + 1) * PAGE_SIZE));
const canAdvance = computed(() => page.value + 1 < pageCount.value || !!messages.hasMore[props.chatId]);
const pageDots = computed(() => {
  const count = Math.min(7, pageCount.value);
  const start = Math.max(0, Math.min(page.value - 3, pageCount.value - count));
  return Array.from({ length: count }, (_, index) => start + index);
});
let lastWheelAt = 0;
let wheelDirection = 0;

function onWheel(event: WheelEvent) {
  if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  const direction = Math.sign(event.deltaY);
  if (!direction) return;
  const now = performance.now();
  const sameGesture = direction === wheelDirection && now - lastWheelAt < 160;
  if (sameGesture || (direction > 0 ? canAdvance.value : page.value > 0)) {
    if (event.cancelable) event.preventDefault();
    wheelDirection = direction;
    lastWheelAt = now;
    if (!sameGesture) void turn(direction);
  }
}
watch(() => props.chatId, () => { filter.value = "all"; error.value = ""; });
watch([filter, () => props.chatId], () => {
  motion.value = "media-filter";
  page.value = 0;
});
watch(pageCount, count => { page.value = Math.min(page.value, count - 1); });
watch(requestedAttachmentFilter, request => {
  if (request) filter.value = request.kind;
}, { immediate: true });

function show(item: AttachmentPreview) {
  if ((item.kind === "image" || item.kind === "video") && item.url) {
    const gallery = items.value.filter(entry => (entry.kind === "image" || entry.kind === "video") && entry.url);
    modal.open("image-modal", {
      items: gallery.map(entry => ({ url: entry.url, type: entry.kind, title: entry.label })),
      currentIndex: gallery.findIndex(entry => entry.key === item.key),
    });
  } else modal.open("attachment-preview", item);
}

function hideLeavingPage(element: Element) {
  element.setAttribute("inert", "");
  element.setAttribute("aria-hidden", "true");
}

async function turn(direction: number) {
  if (loading.value) return;
  error.value = "";
  motion.value = direction > 0 ? "media-forward" : "media-back";
  const target = page.value + direction;
  if (target < 0) return;
  if (target < pageCount.value) {
    page.value = target;
    return;
  }
  if (!canAdvance.value) return;
  const chatId = props.chatId;
  const kind = filter.value;
  loading.value = true;
  try {
    await messages.loadOlder(chatId);
    if (chatId === props.chatId && kind === filter.value && target < pageCount.value) page.value = target;
  } catch {
    if (chatId === props.chatId) error.value = "Не удалось загрузить более ранние вложения.";
  } finally { loading.value = false; }
}
</script>

<template>
  <section v-if="chatId" aria-label="Вложения чата" class="grid w-full min-w-0 max-w-full grid-cols-[minmax(0,1fr)] gap-3">
    <FilterMedia v-model:tab="filter" />

    <p v-if="!visibleItems.length" class="p-3 text-center text-xs opacity-70">Вложения не найдены</p>
    <div v-else class="media-display" @wheel="onWheel">
      <div class="media-stage">
      <Transition :name="motion" @before-leave="hideLeavingPage">
        <div :key="filter + '/' + page" class="media-page"
          :class="{ 'media-page--paged': pageCount > 1 }">
          <button v-for="item in visibleItems" :key="item.key" type="button" :title="item.label"
            class="media-tile group grid min-w-0 place-items-center overflow-hidden rounded-xl border border-(--menu-border) bg-(--menu-hover) text-xs hover:border-(--chat-panel-accent) focus-visible:outline-(--chat-panel-accent)"
            @click="show(item)">
            <img v-if="item.kind === 'image' && item.url" :src="item.url" :alt="item.label" loading="lazy" class="size-full object-cover" />
            <span v-else class="grid w-full min-w-0 justify-items-center gap-2 px-1.5">
              <component :is="icons[item.kind]" class="size-5 text-(--chat-panel-accent)" />
              <span class="max-w-full truncate">{{ item.label }}</span>
            </span>
          </button>
        </div>
      </Transition>
      </div>
      <nav v-if="pageCount > 1 || canAdvance" class="page-rail" aria-label="Страницы вложений">
        <button type="button" class="page-step" aria-label="Предыдущая страница вложений"
          :disabled="page === 0 || loading" @click="turn(-1)"><ChevronUp class="size-3" /></button>
        <button v-for="dot in pageDots" :key="dot" type="button" class="page-dot"
          :aria-label="'Страница ' + (dot + 1)" :aria-current="dot === page ? 'page' : undefined"
          :disabled="loading" @click="dot !== page && turn(dot - page)"><span /></button>
        <button type="button" class="page-step" aria-label="Следующая страница вложений"
          :disabled="!canAdvance || loading" @click="turn(1)"><ChevronDown class="size-3" /></button>
        <span class="sr-only" aria-live="polite">{{ loading ? "Загрузка…" : (page + 1) + " / " + pageCount }}</span>
      </nav>
    </div>
    <button v-if="!visibleItems.length && canAdvance" type="button" class="justify-self-center text-xs text-on-surface-variant"
      :disabled="loading" @click="turn(1)">{{ loading ? "Загрузка…" : "Загрузить ещё" }}</button>
    <p v-if="error" role="status" class="text-xs">{{ error }}</p>
  </section>
</template>

<style scoped>
.media-display { display: flex; width: 100%; min-width: 0; gap: 4px; }
.media-stage { display: grid; grid-template-columns: minmax(0, 1fr); flex: 1 1 0; min-width: 0; overflow: hidden; }
.media-page { display: grid; grid-area: 1 / 1; grid-template-columns: repeat(3, minmax(0, 1fr)); align-content: start; gap: 5px; min-width: 0; }
.media-page--paged { min-height: 287px; }
.media-tile { width: 100%; max-width: 100px; height: 68px; min-height: 0; }
.page-rail { display: grid; flex: 0 0 15px; align-content: center; justify-items: center; }
.page-step, .page-dot { display: grid; width: 15px; place-items: center; border-radius: 6px; }
.page-step { height: 17px; }
.page-step:disabled { opacity: .25; }
.page-dot { height: 17px; }
.page-step:not(:disabled):hover, .page-dot:hover { background: var(--menu-hover); }
.page-dot span { width: 4px; height: 4px; border-radius: 999px; background: currentColor; opacity: .45; transition: height 180ms ease, opacity 180ms ease, background 180ms ease; }
.page-dot[aria-current="page"] span { height: 13px; background: var(--chat-panel-accent, var(--color-accent)); opacity: 1; }
.media-forward-enter-active, .media-forward-leave-active,
.media-back-enter-active, .media-back-leave-active,
.media-filter-enter-active, .media-filter-leave-active {
  transition: transform 230ms ease, opacity 180ms ease;
}
.media-forward-leave-active, .media-back-leave-active, .media-filter-leave-active { pointer-events: none; }
.media-forward-enter-from, .media-back-leave-to { opacity: 0; transform: translateY(14px); }
.media-back-enter-from, .media-forward-leave-to { opacity: 0; transform: translateY(-14px); }
.media-filter-enter-from, .media-filter-leave-to { opacity: 0; transform: translateY(6px); }
@media (prefers-reduced-motion: reduce) {
  .media-forward-enter-active, .media-forward-leave-active,
  .media-back-enter-active, .media-back-leave-active,
  .media-filter-enter-active, .media-filter-leave-active { transition: none; }
}
</style>
