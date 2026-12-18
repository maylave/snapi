<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { useSettingsStore } from "@/stores/settings";
import { rightSidebarWidth, sidebarWidth } from "@/config/Settings/appearance/Sidebar";

const props = defineProps<{ side: "left" | "right" }>();
const settings = useSettingsStore();
const definition = computed(() => props.side === "left" ? sidebarWidth : rightSidebarWidth);
const width = computed(() => Number(settings.get(definition.value)));
const preview = ref<number>();
let drag: { pointer: number; x: number; width: number; max: number; host: HTMLElement } | undefined;

const minimum = computed(() => definition.value.range?.min ?? 200);
function limit(value: number, max: number) {
  return Math.round(Math.max(minimum.value, Math.min(max, value)));
}
function maximum(host: HTMLElement) {
  const available = host.parentElement?.querySelector(".chat-workspace")?.clientWidth;
  const normal = definition.value.range?.max ?? 400;
  return available === undefined ? normal : Math.max(minimum.value, Math.min(normal, width.value + available - 260));
}
function start(event: PointerEvent) {
  if (event.button !== 0 || drag) return;
  const handle = event.currentTarget as HTMLElement;
  const host = handle.parentElement;
  if (!host) return;
  event.preventDefault();
  handle.focus();
  handle.setPointerCapture(event.pointerId);
  drag = { pointer: event.pointerId, x: event.clientX, width: width.value, max: maximum(handle), host };
  host.classList.add("sidebar-resizing");
}
function move(event: PointerEvent) {
  if (!drag || drag.pointer !== event.pointerId) return;
  const direction = props.side === "left" ? 1 : -1;
  preview.value = limit(drag.width + direction * (event.clientX - drag.x), drag.max);
  drag.host.style.setProperty(definition.value.css!.var as string, preview.value + "px");
}
function finish(event?: PointerEvent) {
  if (!drag || (event && drag.pointer !== event.pointerId)) return;
  if (event?.type === "pointerup" && preview.value !== undefined) settings.set(definition.value, preview.value);
  drag.host.style.removeProperty(definition.value.css!.var as string);
  drag.host.classList.remove("sidebar-resizing");
  preview.value = undefined;
  drag = undefined;
}
function keyboard(event: KeyboardEvent) {
  const direction = props.side === "left" ? 1 : -1;
  const max = maximum(event.currentTarget as HTMLElement);
  let next: number;
  switch (event.key) {
    case "ArrowLeft": next = width.value - 10 * direction; break;
    case "ArrowRight": next = width.value + 10 * direction; break;
    case "Home": next = minimum.value; break;
    case "End": next = max; break;
    default: return;
  }
  event.preventDefault();
  event.stopPropagation();
  settings.set(definition.value, limit(next, max));
}
onBeforeUnmount(() => finish());
</script>

<template>
  <div class="resize-handle" role="separator" aria-orientation="vertical" tabindex="0"
    :aria-label="definition.label" :aria-valuemin="minimum" :aria-valuemax="definition.range?.max"
    :aria-valuenow="preview ?? width"
    @pointerdown="start" @pointermove="move" @pointerup="finish" @pointercancel="finish"
    @lostpointercapture="finish" @keydown="keyboard" />
</template>

<style scoped>
.resize-handle {
  position: relative;
  z-index: 25;
  flex: 0 0 8px;
  margin-inline: -4px;
  cursor: col-resize;
  touch-action: none;
  outline: none;
}
.resize-handle::after {
  content: "";
  position: absolute;
  inset: 0 auto 0 calc(50% - 1px);
  width: 2px;
  background: var(--color-accent);
  opacity: 0;
  transition: opacity 140ms ease;
}
.resize-handle:hover::after, .resize-handle:focus-visible::after,
.sidebar-resizing > .resize-handle::after { opacity: .8; }
</style>
