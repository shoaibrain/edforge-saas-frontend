import type { LayerId } from '../engine'

/**
 * The layer owns the fill (CL-8). Each entry sets the three values a tile, a
 * badge and a bar read: `--lyf` the fill, `--lyb` the mark, `--lyi` the ink.
 * Holidays and leave are absence, so they carry the events' neutral values.
 */
const NEUTRAL = '[--lyf:var(--layer-events-fill)] [--lyb:rgb(var(--text-secondary))] [--lyi:rgb(var(--text-primary))]'

export const LAYER_VALUES: Readonly<Record<LayerId, string>> = {
  events: NEUTRAL,
  holidays: NEUTRAL,
  leave: NEUTRAL,
  exams: '[--lyf:var(--layer-exams-fill)] [--lyb:rgb(var(--area-academics-mark))] [--lyi:rgb(var(--area-academics-ink))]',
  health: '[--lyf:var(--layer-health-fill)] [--lyb:rgb(var(--area-care-mark))] [--lyi:rgb(var(--area-care-ink))]',
  fees: '[--lyf:var(--layer-fees-fill)] [--lyb:rgb(var(--area-finance-mark))] [--lyi:rgb(var(--area-finance-ink))]',
  staff: '[--lyf:var(--layer-staff-fill)] [--lyb:rgb(var(--area-people-mark))] [--lyi:rgb(var(--area-people-ink))]',
}

/** A neutral badge: the page's own ink on a light gray, for layers with no hue. */
export const NEUTRAL_BADGE = 'bg-[color-mix(in_srgb,rgb(var(--text-secondary))_20%,rgb(var(--background-secondary)))] text-text-primary'

/** Absence is hatched, never a colour. */
export const HATCH =
  'bg-background-secondary bg-[image:repeating-linear-gradient(135deg,color-mix(in_srgb,rgb(var(--text-secondary))_24%,transparent)_0_1.5px,transparent_1.5px_6px),none] shadow-[inset_0_0_0_0.5px_color-mix(in_srgb,rgb(var(--text-secondary))_40%,transparent)] dark:bg-[image:repeating-linear-gradient(135deg,color-mix(in_srgb,rgb(var(--text-secondary))_16%,transparent)_0_1.5px,transparent_1.5px_6px),none]'
