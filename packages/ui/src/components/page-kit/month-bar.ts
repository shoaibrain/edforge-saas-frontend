/** Bar height in px for a value against the year's largest. Never zero, so an empty month still shows a baseline. */
export function monthBarHeight(value: number, max: number, tallest = 56): number {
  if (max <= 0 || value <= 0) return 2
  return Math.max(2, Math.round((value / max) * tallest))
}
