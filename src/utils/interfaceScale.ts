export const interfaceScaleRange = { min: 75, max: 175, step: 5, unit: "%" };

export function clampInterfaceScale(value: number) {
  const { min, max, step } = interfaceScaleRange;
  if (!Number.isFinite(value)) return 100;
  return Math.min(max, Math.max(min, Math.round(value / step) * step));
}

export function automaticInterfaceScale(screen: Pick<Screen, "availWidth" | "availHeight">) {
  const size = Math.min(screen.availWidth, screen.availHeight * 16 / 9);
  if (size >= 3200) return 140;
  if (size >= 2400) return 125;
  if (size >= 1750) return 110;
  return 100;
}

export function interfaceScale(automatic: boolean, manual: number) {
  return automatic ? automaticInterfaceScale(window.screen) : clampInterfaceScale(manual);
}
