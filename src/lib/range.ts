export function feetToPixels(rangeFt: number, dpi: number, gridMultiplier: number): number {
  if (!Number.isFinite(rangeFt) || rangeFt < 0) return 0;
  const m = Number.isFinite(gridMultiplier) && gridMultiplier > 0 ? gridMultiplier : 5;
  return Math.round((rangeFt / m) * dpi);
}
