/** Filter chips on the finance lists: off is neutral, selected is the tint, as every selected control is. 44 high on touch (HQ QA P1-8), as the kit's FilterChips. */
export const CHIP = 'inline-flex h-8 touch:h-11 items-center gap-1.5 rounded-full border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
export const CHIP_OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-primary)/0.75)]'
export const CHIP_SELECTED = 'border-transparent bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] font-semibold'
