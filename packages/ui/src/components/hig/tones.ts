/**
 * Colour by role (#717 plan §2.4, decision 12). An area colour appears only on
 * that area's tiles, charts and moment card; a status colour only for status.
 * Marks (dots, bars, rings, lines) read the `-mark` token of their tone.
 */
export type AreaTone = 'academics' | 'finance' | 'people'
export type StatusTone = 'success' | 'warning' | 'danger' | 'neutral'
export type MarkTone = AreaTone | StatusTone

const AREAS: readonly string[] = ['academics', 'finance', 'people']

/** The CSS colour of a tone's mark: `rgb(var(--area-finance-mark))`, `rgb(var(--state-warning-mark))`. */
export function markColor(tone: MarkTone): string {
  return AREAS.includes(tone) ? `rgb(var(--area-${tone}-mark))` : `rgb(var(--state-${tone}-mark))`
}
