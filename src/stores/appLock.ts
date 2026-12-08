import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { authenticate, checkStatus } from "@choochmeque/tauri-plugin-biometry-api";
import { invoke, isTauri } from "@tauri-apps/api/core";

const usesWindowsHello = /Windows/i.test(navigator.userAgent);

const STORAGE_KEY = "snapi.appLock.v1";
export const pinAttemptLimits = [3, 5, 8, 10] as const;
export const pinRetryDelays = [15, 30, 60, 120, 300] as const;
const defaultProtection = { enabled: true, limit: 5, delay: 30 };
const PIN_FORMAT = /^\d{4,8}$/;
export const lockDelays = [0, 1, 5, 15, 30, 60] as const;
type LockDelay = (typeof lockDelays)[number];

interface LockConfig {
  salt: number[];
  length?: number;
  digest: number[];
  timeout: LockDelay;
  biometric: boolean;
  protection?: typeof defaultProtection;
  attempts: number;
  retryAfter: number;
}

function readConfig(): LockConfig | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    const value = JSON.parse(saved) as LockConfig | null;
    return value?.salt?.length === 16 && value.digest?.length === 32
      && lockDelays.includes(value.timeout) ? value : null;
  } catch {
    return null;
  }
}

async function derivePin(pin: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt,
    iterations: 600_000,
    hash: "SHA-256",
  }, key, 256));
}

export const useAppLockStore = defineStore("app-lock", () => {
  const config = ref(readConfig());
  const locked = ref(!!config.value);
  const enabled = computed(() => config.value !== null);
  const pinLength = computed(() => {
    const length = config.value?.length;
    return typeof length === "number" && Number.isInteger(length) && length >= 4 && length <= 8 ? length : undefined;
  });
  const timeout = computed(() => config.value?.timeout ?? 5);
  const biometric = computed(() => config.value?.biometric ?? false);
  const protection = computed(() => config.value?.protection ?? defaultProtection);
  const retryAfter = computed(() => protection.value.enabled ? (config.value?.retryAfter ?? 0) : 0);
  const busy = ref(false);

  function save(next: LockConfig | null) {
    if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(STORAGE_KEY);
    config.value = next;
  }

  function lock() {
    if (enabled.value) locked.value = true;
  }

  async function checkPin(pin: string) {
    const current = config.value;
    if (!current) throw new Error("PIN-код ещё не настроен.");
    const remaining = Math.ceil((retryAfter.value - Date.now()) / 1000);
    if (remaining > 0) {
      throw new Error("Слишком много попыток. Повторите через " + remaining + " сек.");
    }
    const candidate = await derivePin(pin, Uint8Array.from(current.salt));
    let difference = 0;
    for (const [index, byte] of candidate.entries()) difference |= byte ^ (current.digest[index] ?? 0);
    if (difference) {
      const policy = protection.value;
      if (policy.enabled) {
        const attempts = current.attempts + 1;
        const blocked = attempts >= policy.limit;
        save({
          ...current,
          attempts: blocked ? 0 : attempts,
          retryAfter: blocked ? Date.now() + policy.delay * 1000 : 0,
        });
        if (blocked) throw new Error("Слишком много попыток. Повторите через " + policy.delay + " сек.");
      }
      throw new Error("Неверный PIN-код.");
    }
    save({ ...current, length: current.length ?? pin.length, attempts: 0, retryAfter: 0 });
  }

  async function run(operation: () => Promise<void>) {
    if (busy.value) throw new Error("Дождитесь завершения проверки.");
    busy.value = true;
    try {
      await operation();
    } finally {
      busy.value = false;
    }
  }

  function setPin(pin: string, previousPin: string) {
    return run(async () => {
      if (locked.value) throw new Error("Сначала разблокируйте Snapi.");
      if (!PIN_FORMAT.test(pin)) throw new Error("Введите PIN из 4–8 цифр.");
      if (config.value) await checkPin(previousPin);
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const digest = await derivePin(pin, salt);
      if (locked.value) throw new Error("Сначала разблокируйте Snapi.");
      save({
        salt: [...salt], digest: [...digest], length: pin.length, timeout: timeout.value,
        biometric: biometric.value, protection: protection.value, attempts: 0, retryAfter: 0,
      });
    });
  }

  function removePin(pin: string) {
    return run(async () => {
      if (locked.value) throw new Error("Сначала разблокируйте Snapi.");
      await checkPin(pin);
      save(null);
    });
  }

  function unlockWithPin(pin: string, onVerified?: () => Promise<void>) {
    return run(async () => {
      if (!PIN_FORMAT.test(pin)) throw new Error("Введите PIN из 4–8 цифр.");
      await checkPin(pin);
      await onVerified?.();
      locked.value = false;
    });
  }

  async function biometricAvailable() {
    if (!isTauri()) return false;
    try {
      if (usesWindowsHello) return await invoke<boolean>("windows_hello_available");
      return (await checkStatus()).isAvailable;
    } catch {
      return false;
    }
  }

  async function verifyBiometric() {
    if (!await biometricAvailable()) throw new Error("На устройстве недоступна системная биометрия.");
    try {
      if (usesWindowsHello) {
        if (await invoke<boolean>("verify_windows_hello")) return;
        throw new Error("Windows Hello verification failed");
      }
      await authenticate("Подтвердите доступ к Snapi", {
        title: "Разблокировка Snapi",
        cancelTitle: "Отмена",
        allowDeviceCredential: false,
      });
    } catch {
      throw new Error("Проверка отменена или не пройдена. Используйте PIN-код.");
    }
  }

  function setBiometric(value: boolean) {
    return run(async () => {
      if (locked.value || !config.value) throw new Error("Сначала разблокируйте Snapi.");
      if (value) await verifyBiometric();
      if (locked.value) throw new Error("Сначала разблокируйте Snapi.");
      save({ ...config.value, biometric: value });
    });
  }

  function unlockWithBiometric(onVerified?: () => Promise<void>) {
    return run(async () => {
      if (!config.value?.biometric) throw new Error("Вход через биометрию отключён.");
      await verifyBiometric();
      save({ ...config.value, attempts: 0, retryAfter: 0 });
      await onVerified?.();
      locked.value = false;
    });
  }

  function setProtection(patch: Partial<typeof defaultProtection>) {
    if (locked.value || busy.value || !config.value) return;
    const next = { ...protection.value, ...patch };
    if (!pinAttemptLimits.some(value => value === next.limit) ||
        !pinRetryDelays.some(value => value === next.delay)) return;
    save({ ...config.value, protection: next, attempts: 0, retryAfter: 0 });
  }

  function setTimeoutMinutes(value: number) {
    const delay = lockDelays.find(item => item === value);
    if (!locked.value && config.value && delay !== undefined) save({ ...config.value, timeout: delay });
  }

  return {
    enabled, locked, pinLength, timeout, biometric, protection, retryAfter, setProtection, busy, lock, setPin, removePin, unlockWithPin,
    biometricAvailable, setBiometric, unlockWithBiometric, setTimeoutMinutes,
  };
});
