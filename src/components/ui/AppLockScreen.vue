<script setup lang="ts">
import { nextTick, onMounted, ref } from "vue";
import { Fingerprint, LockKeyhole } from "lucide-vue-next";
import PinCells from "./PinCells.vue";
import { waitForPinFeedback } from "@/utils/pinFeedback";
import { useAppLockStore } from "@/stores/appLock";

const lock = useAppLockStore();
const pin = ref("");
const cells = ref<InstanceType<typeof PinCells>>();
const error = ref("");
const invalid = ref(false);
const success = ref(false);
const canUseBiometrics = ref(false);

onMounted(async () => {
  cells.value?.focus();
  if (lock.biometric) canUseBiometrics.value = await lock.biometricAvailable();
});

async function unlock(useBiometrics = false) {
  if (lock.busy) return;
  error.value = "";
  invalid.value = false;
  await nextTick();
  const onVerified = () => {
    success.value = true;
    return waitForPinFeedback();
  };
  try {
    if (useBiometrics) await lock.unlockWithBiometric(onVerified);
    else await lock.unlockWithPin(pin.value, onVerified);
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "Не удалось разблокировать Snapi.";
    invalid.value = !useBiometrics;
    await nextTick();
    cells.value?.focus(true);
  }
}
</script>

<template>
  <main class="lock-screen">
    <form class="lock-card" aria-labelledby="lock-title" @submit.prevent="unlock()">
      <div class="lock-icon"><LockKeyhole :size="26" aria-hidden="true" /></div>
      <h1 id="lock-title">Snapi заблокирован</h1>
      <p class="lock-label">Введите PIN-код</p>
      <PinCells
        ref="cells"
        v-model="pin"
        label="PIN-код"
        :length="lock.pinLength"
        :disabled="lock.busy"
        :invalid="invalid"
        :success="success"
        @update:model-value="invalid = false; error = ''"
      />
      <p v-if="error" role="alert" class="lock-error">{{ error }}</p>
      <button type="submit" class="lock-primary" :disabled="lock.busy || pin.length < (lock.pinLength ?? 4)">
        Разблокировать
      </button>
      <button v-if="canUseBiometrics" type="button" class="lock-secondary" :disabled="lock.busy" @click="unlock(true)">
        <Fingerprint :size="18" aria-hidden="true" />
        Войти через биометрию
      </button>
    </form>
  </main>
</template>

<style scoped>
.lock-screen {
  display: grid;
  min-height: 100dvh;
  place-items: center;
  padding: clamp(12px, 4vw, 32px);
  background: radial-gradient(ellipse at 50% 30%, var(--color-surface-container) 0%, var(--color-background) 72%);
  color: var(--color-on-surface);
}
.lock-card {
  display: grid;
  justify-items: center;
  gap: 14px;
  width: min(100%, 460px);
  min-width: 0;
  padding: clamp(18px, 5vw, 36px);
  border: 1px solid var(--menu-border);
  border-radius: 24px;
  background: var(--color-surface-container);
  box-shadow: var(--menu-shadow);
  text-align: center;
}
.lock-icon {
  display: grid;
  width: 54px;
  height: 54px;
  place-items: center;
  border-radius: 16px;
  color: var(--color-accent);
  background: color-mix(in srgb, currentColor 12%, transparent);
}
h1 { margin: 0; font-size: clamp(1.25rem, 3.5vw, 1.65rem); font-weight: 650; }
.lock-label { color: var(--color-on-surface-variant); font-size: .9rem; }
.lock-error { color: #fb7185; font-size: .875rem; }
.lock-primary, .lock-secondary {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  width: 100%;
  min-height: 44px;
  border-radius: 12px;
  font-weight: 600;
}
.lock-primary { margin-top: 6px; background: var(--color-accent); color: var(--color-background); }
.lock-secondary { border: 1px solid var(--menu-border); }
button:disabled { opacity: .55; cursor: default; }
</style>
