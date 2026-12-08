<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from "vue";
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
const showPin = ref(!lock.biometric);
const canUseBiometrics = ref(false);
const retrySeconds = ref(0);
let initialAttempted = false;
let mounted = false;

function onVerified() {
  success.value = true;
  return waitForPinFeedback();
}

async function focusPin(select = false) {
  showPin.value = true;
  await nextTick();
  if (document.hasFocus()) cells.value?.focus(select);
}

async function unlockWithPin() {
  if (!showPin.value || lock.busy || retrySeconds.value || pin.value.length < (lock.pinLength ?? 4)) return;

  error.value = "";
  invalid.value = false;
  try {
    await lock.unlockWithPin(pin.value, onVerified);
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "Не удалось разблокировать Snapi.";
    invalid.value = true;
    await focusPin(true);
  }
}

async function unlockWithBiometrics() {
  if (!canUseBiometrics.value || lock.busy) return;
  initialAttempted = true;
  showPin.value = false;
  error.value = "";
  invalid.value = false;
  try {
    await lock.unlockWithBiometric(onVerified);
  } catch {
    await focusPin();
  }
}

function onFocus() {
  if (!initialAttempted && canUseBiometrics.value && !document.hidden && document.hasFocus()) {
    void unlockWithBiometrics();
  } else if (showPin.value && document.activeElement === document.body) {
    cells.value?.focus();
  }
}

watch(() => lock.retryAfter, (deadline, _, onCleanup) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));
  function update() {
    const remaining = Math.max(0, deadline - Date.now());
    const wasWaiting = retrySeconds.value > 0;
    retrySeconds.value = Math.ceil(remaining / 1000);
    if (remaining > 0) timer = setTimeout(update, Math.min(remaining, 1000));
    else if (wasWaiting && lock.locked && !success.value) {
      pin.value = "";
      error.value = "";
      invalid.value = false;
      if (showPin.value) void focusPin();
    }
  }
  update();
}, { immediate: true });

watch(pin, value => {
  error.value = "";
  invalid.value = false;
  if (value.length === (lock.pinLength ?? 8)) void unlockWithPin();
});

onMounted(async () => {
  mounted = true;
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onFocus);
  if (!lock.biometric) {
    await focusPin();
    return;
  }

  const available = await lock.biometricAvailable();
  if (!mounted) return;
  canUseBiometrics.value = available;
  if (available) onFocus();
  else await focusPin();
});

onUnmounted(() => {
  mounted = false;
  window.removeEventListener("focus", onFocus);
  document.removeEventListener("visibilitychange", onFocus);
});
</script>

<template>
  <main class="lock-screen">
    <form class="lock-card" aria-labelledby="lock-title" @submit.prevent="unlockWithPin">
      <div class="lock-icon" aria-hidden="true"><LockKeyhole :size="24" /></div>
      <h1 id="lock-title">Snapi заблокирован</h1>
      <template v-if="showPin || success">
        <p v-if="!success" class="lock-label">
          {{ lock.pinLength ? 'Введите PIN-код' : 'Введите PIN-код и нажмите Enter' }}
        </p>
        <PinCells
          ref="cells"
          v-model="pin"
          label="PIN-код"
          :length="lock.pinLength"
          :disabled="lock.busy || retrySeconds > 0"
          :invalid="invalid"
          :success="success"
          @keydown.enter.prevent="unlockWithPin"
        />
      </template>
      <p v-if="showPin && retrySeconds && !success" class="lock-error">
        Слишком много попыток. Повторите через {{ retrySeconds }} сек.
      </p>
      <p v-else-if="error" role="alert" class="lock-error">{{ error }}</p>
      <button
        v-if="canUseBiometrics && !success"
        type="button"
        class="lock-biometric"
        :disabled="lock.busy"
        aria-label="Войти через биометрию"
        title="Войти через биометрию"
        @click="unlockWithBiometrics"
      >
        <Fingerprint :size="22" aria-hidden="true" />
      </button>
    </form>
  </main>
</template>

<style scoped>
.lock-screen {
  display: grid;
  min-height: var(--snapi-viewport-height, 100dvh);
  place-items: center;
  padding: clamp(12px, 4vw, 32px);
  background: radial-gradient(ellipse at 50% 30%, var(--color-surface-container) 0%, var(--color-background) 72%);
  color: var(--color-on-surface);
}
.lock-card {
  display: grid;
  justify-items: center;
  gap: 12px;
  width: min(100%, 448px);
  min-width: 0;
  padding: clamp(18px, 5vw, 32px);
  border: 1px solid var(--menu-border);
  border-radius: 24px;
  background: var(--color-surface-container);
  box-shadow: var(--menu-shadow);
  text-align: center;
}
.lock-icon {
  display: grid;
  width: 46px;
  height: 46px;
  place-items: center;
  border-radius: 14px;
  color: var(--color-accent);
  background: color-mix(in srgb, currentColor 12%, transparent);
}
h1 { margin: 0; font-size: clamp(1.15rem, 3.5vw, 1.5rem); font-weight: 650; }
.lock-label { color: var(--color-on-surface-variant); font-size: .9rem; }
.lock-error { color: #fb7185; font-size: .875rem; }
.lock-biometric {
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border: 1px solid var(--menu-border);
  border-radius: 14px;
  color: var(--color-accent);
}
.lock-biometric:not(:disabled):hover { background: color-mix(in srgb, currentColor 12%, transparent); }
.lock-biometric:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
.lock-biometric:disabled { opacity: .55; cursor: default; }
</style>
