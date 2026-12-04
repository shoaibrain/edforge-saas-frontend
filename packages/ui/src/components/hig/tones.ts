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

/**
 * The crayon box (#756 §3.1): area icon chips, Today cards, setup groups. Never on the dock, titles or buttons (D1).
 */
export type CrayonHue = 'teal' | 'orange' | 'violet' | 'gold' | 'blue' | 'red'

/** The saturated crayon, for icon chips under a white icon. */
export const CRAYON_FILL: Record<CrayonHue, string> = {
  teal: 'bg-[rgb(var(--crayon-teal))]',
  orange: 'bg-[rgb(var(--crayon-orange))]',
  violet: 'bg-[rgb(var(--crayon-violet))]',
  gold: 'bg-[rgb(var(--crayon-gold))]',
  blue: 'bg-[rgb(var(--crayon-blue))]',
  red: 'bg-[rgb(var(--crayon-red))]',
}

/** The crayon's soft fill and its ink, for a card in that crayon. */
export const CRAYON_SURFACE: Record<CrayonHue, string> = {
  teal: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  violet: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  gold: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  red: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
}

/** The crayon's ink alone, for text on a neutral surface in that crayon's card. */
export const CRAYON_INK: Record<CrayonHue, string> = {
  teal: 'text-[rgb(var(--crayon-teal-ink))]',
  orange: 'text-[rgb(var(--crayon-orange-ink))]',
  violet: 'text-[rgb(var(--crayon-violet-ink))]',
  gold: 'text-[rgb(var(--crayon-gold-ink))]',
  blue: 'text-[rgb(var(--crayon-blue-ink))]',
  red: 'text-[rgb(var(--crayon-red-ink))]',
}
