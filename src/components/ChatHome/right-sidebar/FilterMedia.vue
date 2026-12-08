<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ChevronLeft, ChevronRight } from "lucide-vue-next";
import { attachmentTypes, type AttachmentKind } from "./attachmentTypes";

type Filter = AttachmentKind | "all";
const props = defineProps<{ tab: Filter }>();
const emit = defineEmits<{ "update:tab": [value: Filter] }>();
const tabs = [["all", "Все"], ...attachmentTypes] as const;
const viewport = ref<HTMLElement>();
const track = ref<HTMLElement>();
const marker = ref({ width: "0px", transform: "translateX(0px)", opacity: 0 });
const atStart = ref(true);
const atEnd = ref(false);
let observer: ResizeObserver | undefined;

function updateEdges() {
  const view = viewport.value;
  if (!view) return;
  atStart.value = view.scrollLeft <= 1;
  atEnd.value = view.scrollLeft + view.clientWidth >= view.scrollWidth - 1;
}

function positionMarker(reveal = false) {
  const selected = track.value?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
  const view = viewport.value;
  if (!selected || !view) return;
  marker.value = { width: selected.offsetWidth + "px", transform: "translateX(" + selected.offsetLeft + "px)", opacity: 1 };
  if (reveal) {
    const left = selected.offsetLeft - 4;
    const right = selected.offsetLeft + selected.offsetWidth + 4;
    if (left < view.scrollLeft) view.scrollTo({ left });
    else if (right > view.scrollLeft + view.clientWidth) view.scrollTo({ left: right - view.clientWidth });
  }
  updateEdges();
}

function slide(direction: number) {
  if (viewport.value) viewport.value.scrollBy({ left: direction * viewport.value.clientWidth * 0.8 });
}

watch(() => props.tab, async () => { await nextTick(); positionMarker(true); }, { flush: "post" });
onMounted(() => {
  positionMarker(true);
  observer = new ResizeObserver(() => positionMarker());
  if (viewport.value) observer.observe(viewport.value);
  if (track.value) observer.observe(track.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div class="flex w-full min-w-0 items-center rounded-full border border-(--menu-border) bg-(--menu-hover)">
    <button type="button" class="nav-arrow" :disabled="atStart" aria-label="Предыдущие категории" @click="slide(-1)">
      <ChevronLeft class="size-3.5" />
    </button>
    <div ref="viewport" class="filter-scroll min-w-0 flex-1 overflow-x-auto" @scroll.passive="updateEdges">
      <div ref="track" class="relative flex w-max items-center gap-1 p-1">
        <span aria-hidden="true" class="filter-marker absolute inset-y-1 left-0 rounded-full bg-(--chat-panel-accent)"
          :style="marker" />
        <button v-for="[key, label] in tabs" :key="key" type="button" :aria-pressed="tab === key"
          class="relative shrink-0 rounded-full px-2.5 py-1.5 text-xs transition-transform motion-safe:active:scale-95"
          :class="tab === key ? 'text-(--chat-panel-accent-text)' : 'hover:bg-(--menu-hover)'"
          @click="emit('update:tab', key)">{{ label }}</button>
      </div>
    </div>
    <button type="button" class="nav-arrow" :disabled="atEnd" aria-label="Следующие категории" @click="slide(1)">
      <ChevronRight class="size-3.5" />
    </button>
  </div>
</template>

<style scoped>
.filter-scroll { scrollbar-width: none; scroll-behavior: smooth; }
.filter-marker { pointer-events: none; transition: transform 280ms cubic-bezier(.34, 1.4, .64, 1), width 230ms ease, opacity 150ms ease; }
.nav-arrow { display: grid; width: 25px; flex-shrink: 0; place-items: center; border-radius: 999px; }
.nav-arrow:not(:disabled):hover { background: var(--menu-hover); }
.nav-arrow:disabled { opacity: .25; }
@media (prefers-reduced-motion: reduce) {
  .filter-scroll { scroll-behavior: auto; }
  .filter-marker { transition: none; }
}
</style>
