export function waitForPinFeedback() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
  return new Promise<void>(resolve => setTimeout(resolve, 340));
}
