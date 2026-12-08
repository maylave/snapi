<script setup lang="ts">
import { computed, ref } from "vue";
import { Check } from "lucide-vue-next";

const pin = defineModel<string>({ required: true });
const props = defineProps<{
  label: string;
  length?: number;
  disabled?: boolean;
  invalid?: boolean;
  success?: boolean;
}>();

const input = ref<HTMLInputElement>();
const limit = computed(() => props.length ?? 8);
const cellCount = computed(() => props.length ?? (pin.value.length >= 6 ? 8 : pin.value.length >= 4 ? 6 : 4));

function onInput(event: Event) {
  const field = event.target as HTMLInputElement;
  const caret = (field.value.slice(0, field.selectionStart ?? undefined).match(/\d/g) ?? []).length;
  const cleaned = field.value.replace(/\D/g, "").slice(0, limit.value);
  if (field.value !== cleaned) {
    field.value = cleaned;
    field.setSelectionRange(Math.min(caret, cleaned.length), Math.min(caret, cleaned.length));
  }
  pin.value = cleaned;
}

defineExpose({
  focus(select = false) {
    input.value?.focus();
    if (select) input.value?.select();
  },
});
</script>

<template>
  <div
    class="pin-cells"
    :class="{ 'pin-cells--invalid': invalid, 'pin-cells--success': success }"
    :style="{ '--pin-columns': cellCount }"
  >
    <input
      ref="input"
      :value="pin"
      :aria-label="label"
      :aria-invalid="invalid || undefined"
      :disabled="disabled"
      class="pin-cells__input"
      type="password"
      inputmode="numeric"
      enterkeyhint="go"
      autocomplete="off"
      spellcheck="false"
      @input="onInput"
    />
    <div class="pin-cells__row" aria-hidden="true">
      <span
        v-for="index in cellCount"
        :key="index"
        class="pin-cells__cell"
        :class="{ 'is-filled': index <= pin.length, 'is-next': index === Math.min(pin.length + 1, cellCount) }"
      >
        <span v-if="index <= pin.length" class="pin-cells__dot"></span>
      </span>
    </div>
    <div v-if="success" class="pin-cells__merged" aria-hidden="true"><Check :size="24" /></div>
  </div>
</template>

<style scoped>
.pin-cells {
  --pin-size: clamp(26px, 8.5vw, 46px);
  --pin-gap: clamp(3px, 1.25vw, 7px);
  display: grid;
  place-items: center;
  position: relative;
  min-height: var(--pin-size);
  width: 100%;
}
.pin-cells__input {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  opacity: 0;
  font-size: 16px;
  cursor: text;
}
.pin-cells__row {
  display: grid;
  width: min(100%, calc(var(--pin-columns) * (var(--pin-size) + var(--pin-gap)) - var(--pin-gap)));
  grid-template-columns: repeat(var(--pin-columns), minmax(0, 1fr));
  gap: var(--pin-gap);
  align-items: center;
  transition: width 180ms ease;
}
.pin-cells__cell {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border: 1px solid var(--menu-border, rgb(255 255 255 / 14%));
  border-radius: clamp(7px, 2vw, 12px);
  background: var(--color-surface-container-high);
  color: var(--color-accent);
  animation: pin-cell-in 180ms ease both;
}
.pin-cells__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}
.pin-cells__cell.is-filled {
  border-color: color-mix(in srgb, currentColor 50%, transparent);
}
.pin-cells:focus-within .is-next {
  outline: 2px solid currentColor;
  outline-offset: 1px;
}
.pin-cells--invalid .pin-cells__row {
  animation: pin-shake 300ms ease-out;
}
.pin-cells--invalid .pin-cells__cell {
  color: #fb7185;
  border-color: currentColor;
  background: color-mix(in srgb, currentColor 14%, var(--color-surface-container-high));
}
.pin-cells--success .pin-cells__row {
  animation: pin-merge 280ms ease-in-out forwards;
}
.pin-cells__merged {
  position: absolute;
  display: grid;
  place-items: center;
  width: var(--pin-size);
  height: var(--pin-size);
  border-radius: 12px;
  color: var(--color-background);
  background: var(--color-accent);
  animation: pin-cell-in 160ms 170ms both;
}
@keyframes pin-cell-in {
  from { opacity: 0; transform: scale(.8); }
  to { opacity: 1; transform: scale(1); }
}
@keyframes pin-shake {
  25%, 75% { transform: translateX(-4px); }
  50% { transform: translateX(4px); }
}
@keyframes pin-merge {
  65% { transform: scaleX(.24); opacity: .8; }
  to { transform: scaleX(.12); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .pin-cells__row { transition: none; }
  .pin-cells__cell, .pin-cells--invalid .pin-cells__row, .pin-cells__merged { animation: none; }
  .pin-cells--success .pin-cells__row { visibility: hidden; animation: none; }
}
</style>
