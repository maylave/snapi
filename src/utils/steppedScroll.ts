import type { Directive } from "vue";

const cleanups = new WeakMap<HTMLElement, () => void>();

function enable(pane: HTMLElement) {
  let remaining = 0;
  let frame = 0;
  let touch: { x: number; y: number } | undefined;

  function advance() {
    frame = 0;
    const step = Math.sign(remaining) * Math.min(Math.abs(remaining), 48);
    const before = pane.scrollTop;
    pane.scrollBy({ top: step, behavior: "instant" });
    remaining -= step;
    if (pane.scrollTop === before) remaining = 0;
    if (Math.abs(remaining) >= 1) frame = requestAnimationFrame(advance);
  }

  function queue(delta: number) {
    if (Math.sign(delta) !== Math.sign(remaining)) remaining = 0;
    remaining = Math.max(-144, Math.min(144, remaining + delta));
    if (!frame) frame = requestAnimationFrame(advance);
  }

  function ownsGesture(target: EventTarget | null) {
    if (!(target instanceof Element)) return false;
    if (target.closest("input, select, textarea, [contenteditable=true], [role=slider]")) return false;
    for (let node: Element | null = target; node && node !== pane; node = node.parentElement) {
      if (node.scrollHeight > node.clientHeight && /^(auto|scroll)$/.test(getComputedStyle(node).overflowY)) return false;
    }
    return true;
  }

  function wheel(event: WheelEvent) {
    if (!event.cancelable || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || !ownsGesture(event.target)) return;
    event.preventDefault();
    queue(event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? pane.clientHeight : 1));
  }

  function start(event: TouchEvent) {
    const point = event.touches[0];
    touch = point && event.touches.length === 1 && ownsGesture(event.target) ? { x: point.clientX, y: point.clientY } : undefined;
  }
  function move(event: TouchEvent) {
    const point = event.touches[0];
    if (!touch || !point || event.touches.length !== 1 || !event.cancelable) return;
    const delta = touch.y - point.clientY;
    if (Math.abs(point.clientX - touch.x) > Math.abs(delta)) { touch = undefined; return; }
    event.preventDefault();
    touch = { x: point.clientX, y: point.clientY };
    queue(delta);
  }
  pane.addEventListener("wheel", wheel, { passive: false });
  pane.addEventListener("touchstart", start, { passive: true });
  pane.addEventListener("touchmove", move, { passive: false });
  cleanups.set(pane, () => {
    cancelAnimationFrame(frame);
    pane.removeEventListener("wheel", wheel);
    pane.removeEventListener("touchstart", start);
    pane.removeEventListener("touchmove", move);
    cleanups.delete(pane);
  });
}

const steppedScroll: Directive<HTMLElement, boolean> = {
  mounted(pane, { value }) { if (value) enable(pane); },
  updated(pane, { value, oldValue }) {
    if (value === oldValue) return;
    if (value) enable(pane);
    else cleanups.get(pane)?.();
  },
  unmounted(pane) { cleanups.get(pane)?.(); },
};

export default steppedScroll;
