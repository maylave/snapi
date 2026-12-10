<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
const props = withDefaults(defineProps<{ open: boolean; title: string; message: string; confirmLabel?: string; cancelLabel?: string; highlight?: "confirm" | "cancel" }>(), {
  confirmLabel: "Да", cancelLabel: "Нет", highlight: "confirm",
});
const emit = defineEmits<{ decision: [confirmed: boolean] }>();
const dialog = ref<HTMLDialogElement>();
watch(() => props.open, async open => {
  await nextTick();
  if (open && props.open && !dialog.value?.open) {
    dialog.value?.showModal();
    dialog.value?.querySelector<HTMLButtonElement>("[data-primary]")?.focus();
  } else if (!open && !props.open && dialog.value?.open) dialog.value.close();
}, { immediate: true });
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" :aria-label="title"
      class="confirm-action m-auto rounded-(--menu-radius) border border-(--menu-border) bg-(--color-surface-container) p-5 text-on-surface shadow-(--menu-shadow)"
      @cancel.prevent="emit('decision', false)">
      <h2 class="text-lg font-semibold">{{ title }}</h2>
      <p class="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-on-surface-variant">{{ message }}</p>
      <div class="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" class="confirm-button" :data-primary="highlight === 'cancel' ? '' : undefined" @click="emit('decision', false)">{{ cancelLabel }}</button>
        <button type="button" class="confirm-button" :data-primary="highlight === 'confirm' ? '' : undefined" @click="emit('decision', true)">{{ confirmLabel }}</button>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.confirm-action { width: min(26rem, calc(100% - 2rem)); }
.confirm-action::backdrop { background: rgb(0 0 0 / 55%); }
.confirm-button { min-width: 64px; border: 1px solid var(--menu-border); border-radius: var(--menu-item-radius); padding: 8px 14px; }
.confirm-button[data-primary] { background: var(--color-accent); color: var(--color-on-primary, #111827); }
.confirm-button:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
</style>
