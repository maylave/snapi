<!-- src/components/ui/UiDropdown.vue -->
<script setup lang="ts" generic="T extends string | number">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { Check, ChevronDown } from "lucide-vue-next";

const props = defineProps<{
  modelValue: T;
  options: { value: T; label: string }[];
  title?: string;
}>();

const emit = defineEmits<{ "update:modelValue": [value: T] }>();

const open = ref(false);
const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const list = ref<HTMLUListElement | null>(null);
const current = computed(() =>
  props.options.find((o) => o.value === props.modelValue),
);

const close = () => {
  open.value = false;
  trigger.value?.focus();
};

const select = (value: T) => {
  emit("update:modelValue", value);
  close();
};

const moveFocus = async (event: KeyboardEvent) => {
  const { key } = event;
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) return;
  event.preventDefault();
  const wasOpen = open.value;
  open.value = true;
  await nextTick();
  const items = [...(list.value?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
  if (!items.length) return;
  const selected = props.options.findIndex(({ value }) => value === props.modelValue);
  const focused = items.findIndex((item) => item === document.activeElement);
  const step = key === "ArrowUp" ? -1 : 1;
  const index = key === "Home" ? 0 : key === "End" ? items.length - 1
    : !wasOpen && selected >= 0 ? selected
    : focused < 0 ? (step < 0 ? items.length - 1 : 0)
    : (focused + step + items.length) % items.length;
  items[index]?.focus();
};

const onOutsidePointer = (e: PointerEvent) => {
  if (root.value && !root.value.contains(e.target as Node)) open.value = false;
};

onMounted(() => document.addEventListener("pointerdown", onOutsidePointer));
onBeforeUnmount(() =>
  document.removeEventListener("pointerdown", onOutsidePointer),
);
</script>

<template>
  <div
    ref="root"
    class="relative inline-block min-w-32"
    @keydown="moveFocus"
    @keydown.esc="open && ($event.stopPropagation(), close())"
    @focusout="!root?.contains($event.relatedTarget as Node | null) && (open = false)"
  >
    <button
      ref="trigger"
      type="button"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :title="title"
      :aria-label="title && `${title}: ${current?.label ?? ''}`"
      class="flex h-(--dropdown-height) w-full cursor-pointer items-center justify-between gap-2 rounded-(--toolbar-radius) border border-(--dropdown-trigger-border) bg-(--dropdown-trigger-bg) pr-2 pl-3 text-(length:--toolbar-font-size) text-on-surface outline-none focus-visible:ring-1 focus-visible:ring-accent transition-colors duration-(--toolbar-anim) hover:border-(--dropdown-trigger-border-hover) aria-expanded:border-(--dropdown-trigger-border-hover)"
      @click="open = !open"
    >
      <span class="truncate">{{ current?.label }}</span>
      <ChevronDown
        class="size-3 shrink-0 text-outline transition-transform duration-(--toolbar-anim)"
        :class="open && 'rotate-180'"
      />
    </button>

    <Transition
      enter-active-class="transition duration-(--menu-anim) ease-out"
      leave-active-class="transition duration-(--menu-anim) ease-in"
      enter-from-class="opacity-0 -translate-y-1"
      leave-to-class="opacity-0 -translate-y-1"
    >
      <ul
        v-if="open"
        ref="list"
        role="listbox"
        :aria-label="title"
        class="absolute top-full left-0 z-30 mt-1.5 max-h-64 min-w-full overflow-y-auto rounded-(--menu-item-radius) border border-(--menu-border) bg-(--menu-bg) p-(--menu-padding) shadow-(--menu-shadow) backdrop-blur-(--menu-blur)"
      >
        <li
          v-for="opt in options"
          :key="opt.value"
          role="presentation"
        >
          <button
            type="button"
            role="option"
            tabindex="-1"
            :aria-selected="opt.value === modelValue"
            class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-(--toolbar-radius) px-2.5 py-1.5 text-left text-(length:--toolbar-font-size) text-(--menu-text) outline-none hover:bg-(--menu-hover) focus-visible:bg-(--menu-hover) aria-selected:text-accent"
            @click="select(opt.value)"
          >
            <span class="min-w-0 break-words">{{ opt.label }}</span>
            <Check v-if="opt.value === modelValue" class="size-3 shrink-0" />
          </button>
        </li>
      </ul>
    </Transition>
  </div>
</template>
