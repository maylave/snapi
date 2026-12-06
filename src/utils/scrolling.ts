import type { Directive } from "vue";

const cleanup = new WeakMap<HTMLElement, () => void>();

const scrolling: Directive<HTMLElement> = {
  mounted(element) {
    let timer: ReturnType<typeof setTimeout>;
    let active = false;
    function finish() {
      clearTimeout(timer);
      element.removeAttribute("data-scrolling");
      active = false;
    }
    function onScroll() {
      if (!active) {
        active = true;
        element.setAttribute("data-scrolling", "");
      }
      clearTimeout(timer);
      timer = setTimeout(finish, 140);
    }
    element.addEventListener("scroll", onScroll, { passive: true });
    element.addEventListener("scrollend", finish);
    cleanup.set(element, () => {
      element.removeEventListener("scroll", onScroll);
      element.removeEventListener("scrollend", finish);
      finish();
    });
  },
  unmounted(element) {
    cleanup.get(element)?.();
    cleanup.delete(element);
  },
};

export default scrolling;
