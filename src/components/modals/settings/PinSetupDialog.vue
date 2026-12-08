<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { LockKeyhole, X } from "lucide-vue-next";
import PinCells from "@/components/ui/PinCells.vue";
import { useAppLockStore } from "@/stores/appLock";
import { waitForPinFeedback } from "@/utils/pinFeedback";

const props = defineProps<{ remove?: boolean }>();
const emit = defineEmits<{ close: []; saved: [message: string] }>();
const lock = useAppLockStore();
const dialog = ref<HTMLDialogElement>();
const cells = ref<InstanceType<typeof PinCells>>();
const stage = ref<"current" | "new" | "confirm">(lock.enabled ? "current" : "new");
const currentPin = ref("");
const newPin = ref("");
const entered = ref("");
const error = ref("");
const success = ref(false);
const saving = ref(false);

const title = computed(() => props.remove ? "Отключить PIN" : lock.enabled ? "Изменить PIN" : "Настроить PIN");
const label = computed(() => ({
  current: "Введите текущий PIN",
  new: "Придумайте PIN из 4–8 цифр",
  confirm: "Повторите новый PIN",
})[stage.value]);
const length = computed(() => stage.value === "current" ? lock.pinLength : stage.value === "confirm" ? newPin.value.length : undefined);

onMounted(() => {
  dialog.value?.showModal();
  cells.value?.focus();
});

async function go(next: typeof stage.value, message = "") {
  stage.value = next;
  entered.value = "";
  error.value = message;
  await nextTick();
  cells.value?.focus();
}

function close() {
  if (!lock.busy && !saving.value) dialog.value?.close();
}

async function submit() {
  if (lock.busy || saving.value || entered.value.length < (length.value ?? 4)) return;
  error.value = "";
  if (stage.value === "current" && !props.remove) {
    currentPin.value = entered.value;
    await go("new");
    return;
  }
  if (stage.value === "new") {
    newPin.value = entered.value;
    await go("confirm");
    return;
  }
  if (!props.remove && entered.value !== newPin.value) {
    error.value = "PIN-коды не совпадают.";
    await nextTick();
    cells.value?.focus(true);
    return;
  }

  saving.value = true;
  try {
    if (props.remove) await lock.removePin(entered.value);
    else await lock.setPin(newPin.value, currentPin.value);
    success.value = true;
    await waitForPinFeedback();
    emit("saved", props.remove ? "Блокировка отключена." : "PIN-код сохранён.");
  } catch (reason) {
    const message = reason instanceof Error ? reason.message : "Не удалось сохранить PIN.";
    if (lock.enabled && !props.remove) await go("current", message);
    else error.value = message;
  } finally {
    saving.value = false;
    await nextTick();
    if (error.value) cells.value?.focus(true);
  }
}
</script>

<template>
  <dialog ref="dialog" class="pin-dialog" aria-labelledby="pin-dialog-title" @close="emit('close')" @cancel.prevent="close">
    <form class="pin-dialog__form" @submit.prevent="submit">
      <button class="pin-dialog__close" type="button" aria-label="Закрыть" :disabled="saving" @click="close">
        <X :size="19" aria-hidden="true" />
      </button>
      <span class="pin-dialog__icon"><LockKeyhole :size="22" aria-hidden="true" /></span>
      <h2 id="pin-dialog-title">{{ title }}</h2>
      <p>{{ label }}</p>
      <PinCells
        ref="cells"
        v-model="entered"
        :label="label"
        :length="length"
        :disabled="saving"
        :invalid="!!error"
        :success="success"
        @update:model-value="error = ''"
      />
      <p v-if="error" class="pin-dialog__error" role="alert">{{ error }}</p>
      <div class="pin-dialog__actions">
        <button v-if="stage === 'confirm'" type="button" :disabled="saving" @click="go('new')">Назад</button>
        <button class="pin-dialog__primary" type="submit" :disabled="saving || entered.length < (length ?? 4)">
          {{ stage === 'confirm' ? 'Сохранить PIN' : remove ? 'Отключить PIN' : 'Продолжить' }}
        </button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.pin-dialog {
  position: fixed;
  inset: 0;
  box-sizing: border-box;
  width: min(calc(100% - 24px), 460px);
  max-width: none;
  max-height: calc(var(--snapi-viewport-height, 100dvh) - 24px);
  margin: auto;
  padding: 0;
  overflow: auto;
  border: 1px solid var(--menu-border);
  border-radius: 22px;
  background: var(--color-surface-container);
  color: var(--color-on-surface);
  box-shadow: var(--menu-shadow);
}
.pin-dialog::backdrop { background: rgb(0 0 0 / 55%); backdrop-filter: blur(5px); }
.pin-dialog__form, .pin-dialog__icon { display: grid; justify-items: center; }
.pin-dialog__form { position: relative; gap: 12px; padding: clamp(16px, 5vw, 28px); text-align: center; }
.pin-dialog__icon { place-items: center; width: 46px; height: 46px; border-radius: 14px; color: var(--color-accent); background: color-mix(in srgb, currentColor 12%, transparent); }
h2 { font-size: 1.3rem; font-weight: 650; }
p { color: var(--color-on-surface-variant); font-size: .9rem; }
.pin-dialog__error { color: #fb7185; }
.pin-dialog__close { position: absolute; inset: 10px 10px auto auto; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; }
.pin-dialog__close:hover { background: var(--color-surface-container-high); }
.pin-dialog__actions { display: flex; gap: 8px; width: 100%; margin-top: 6px; }
.pin-dialog__actions button { flex: 1; min-height: 44px; padding: 6px 12px; border: 1px solid var(--menu-border); border-radius: 12px; }
.pin-dialog__actions .pin-dialog__primary { background: var(--color-accent); color: var(--color-background); font-weight: 600; }
button:disabled { opacity: .55; cursor: default; }
</style>
