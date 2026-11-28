/** Crayon tones for People: soft/ink pairs, fills, and tonal buttons. */
import { cn } from '@edforge/ui'
import type { LeaveHue } from '../../lib/people'

export type Hue = 'teal' | 'blue' | 'gold' | 'orange' | 'violet' | 'red'

export const SOFT: Record<Hue | 'muted', string> = {
  teal: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  gold: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  violet: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  red: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
  muted: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

const RING: Record<Hue | 'muted', string> = {
  muted: 'hover:shadow-[inset_0_0_0_1.5px_rgb(var(--border-primary))]',
  teal: 'hover:shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-teal))]',
  blue: 'hover:shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-blue))]',
  gold: 'hover:shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-gold-ink))]',
  orange: 'hover:shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-orange-ink))]',
  violet: 'hover:shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-violet))]',
  red: 'hover:shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-red))]',
}

export const FILL: Record<LeaveHue | Hue, string> = {
  teal: 'bg-[rgb(var(--crayon-teal))]',
  blue: 'bg-[rgb(var(--crayon-blue))]',
  gold: 'bg-[rgb(var(--crayon-gold))]',
  orange: 'bg-[rgb(var(--crayon-orange))]',
  violet: 'bg-[rgb(var(--crayon-violet))]',
  red: 'bg-[rgb(var(--crayon-red))]',
  muted: 'bg-[rgb(var(--border-tertiary))]',
}

export const softOf = (hue: Hue | 'muted') => SOFT[hue]

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:ring-offset-1'

/** Teal opens or gives, red ends (always through a preview), blue messages or exports. */
export function tonal(hue: Hue | 'muted', size: 'sm' | 'md' = 'sm'): string {
  return cn(
    'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-semibold transition-shadow disabled:opacity-50',
    size === 'sm' ? 'h-8 rounded-lg px-3 text-sm' : 'h-10 rounded-xl px-4 text-sm',
    SOFT[hue],
    RING[hue],
    FOCUS,
  )
}

