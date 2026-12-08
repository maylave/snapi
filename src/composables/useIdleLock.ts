import { onMounted, onUnmounted, watch } from "vue";
import { useAppLockStore } from "@/stores/appLock";

export function useIdleLock() {
  const lock = useAppLockStore();
  const events = ["pointermove", "pointerdown", "keydown", "wheel"] as const;
  let deadline = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function check() {
    clearTimeout(timer);
    timer = undefined;
    if (!deadline) return;
    const remaining = deadline - Date.now();
    if (remaining <= 0) lock.lock();
    else timer = setTimeout(check, remaining);
  }

  function activity() {
    if (!lock.enabled || lock.locked || !lock.timeout) return;
    if (deadline && Date.now() >= deadline) {
      check();
      return;
    }
    deadline = Date.now() + lock.timeout * 60_000;
    timer ??= setTimeout(check, lock.timeout * 60_000);
  }

  function reset() {
    clearTimeout(timer);
    timer = undefined;
    deadline = 0;
    activity();
  }

  watch(() => [lock.enabled, lock.locked, lock.timeout], reset, { flush: "sync" });
  onMounted(() => {
    reset();
    for (const event of events) window.addEventListener(event, activity, { passive: true });
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
  });
  onUnmounted(() => {
    clearTimeout(timer);
    for (const event of events) window.removeEventListener(event, activity);
    window.removeEventListener("focus", check);
    document.removeEventListener("visibilitychange", check);
  });
}
