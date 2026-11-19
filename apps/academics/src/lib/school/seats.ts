export type SeatState = 'full' | 'low' | 'ok' | 'none'

/** Full at or over the limit; low under 40% of it; no flag without a limit. */
export function seatState(enrolled: number, max: number | null | undefined): SeatState {
  if (!max || max <= 0) return 'none'
  if (enrolled >= max) return 'full'
  if (enrolled / max < 0.4) return 'low'
  return 'ok'
}
