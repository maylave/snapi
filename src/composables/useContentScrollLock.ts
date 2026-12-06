import { nextTick, ref, watch } from "vue";

export function useContentScrollLock(isReady: () => boolean, view: () => string) {
  const locked = ref(true);

  watch([isReady, view], ([ready], _, onCleanup) => {
    locked.value = true;
    if (!ready) return;

    let cancelled = false;
    let frame = 0;
    onCleanup(() => {
      cancelled = true;
      cancelAnimationFrame(frame);
    });

    void nextTick(() => {
      if (cancelled) return;
      // Give the updated DOM a rendering opportunity before accepting scroll input.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => { locked.value = false; });
      });
    });
  }, { immediate: true, flush: "sync" });

  return locked;
}
