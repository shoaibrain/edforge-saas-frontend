/**
 * People colours by role (#717 plan §2.4): the tint for actions, the People
 * area for its own tiles and charts, the state colours for status, neutral
 * for faces and information.
 */
import { cn } from '@edforge/ui'
import type { JobFamily, LeaveSeries } from '../../lib/people'

export type Tone = 'action' | 'people' | 'success' | 'warning' | 'danger' | 'neutral'

export const SOFT: Record<Tone, string> = {
  action: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  people: 'bg-[rgb(var(--area-people-soft))] text-[rgb(var(--area-people-ink))]',
  success: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
  warning: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  danger: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
  neutral: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

/** Dots and bar fills. */
export const FILL: Record<Tone, string> = {
  action: 'bg-[rgb(var(--tint))]',
  people: 'bg-[rgb(var(--area-people-mark))]',
  success: 'bg-[rgb(var(--state-success-mark))]',
  warning: 'bg-[rgb(var(--state-warning-mark))]',
  danger: 'bg-[rgb(var(--state-danger-mark))]',
  neutral: 'bg-[rgb(var(--state-neutral-mark))]',
}

/** A hollow dot: a step still to do. */
export const HOLLOW = 'shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-mark))]'

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:ring-offset-1'

/** A soft button: the tint opens or gives, danger ends (always through a preview), neutral for the rest. */
export function tonal(tone: Tone, size: 'sm' | 'md' = 'sm'): string {
  return cn(
    'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-semibold transition-shadow disabled:opacity-50 hover:shadow-[inset_0_0_0_1.5px_currentColor]',
    size === 'sm' ? 'h-8 touch:h-11 rounded-lg px-3 text-sm' : 'h-10 rounded-xl px-4 text-sm',
    SOFT[tone],
    FOCUS,
  )
}

/** Leave types on charts (the month strip, leave by type): the categorical palette, the rest neutral. */
export const SERIES_FILL: Record<LeaveSeries, string> = {
  sick: 'bg-[rgb(var(--chart-cat-1))]',
  casual: 'bg-[rgb(var(--chart-cat-2))]',
  annual: 'bg-[rgb(var(--chart-cat-4))]',
  long: 'bg-[rgb(var(--chart-cat-3))]',
  training: 'bg-[rgb(var(--chart-cat-6))]',
  other: 'bg-[rgb(var(--border-tertiary))]',
}

/** The same series as a CSS colour, for hatching. */
export const SERIES_COLOR: Record<LeaveSeries, string> = {
  sick: 'rgb(var(--chart-cat-1))',
  casual: 'rgb(var(--chart-cat-2))',
  annual: 'rgb(var(--chart-cat-4))',
  long: 'rgb(var(--chart-cat-3))',
  training: 'rgb(var(--chart-cat-6))',
  other: 'rgb(var(--text-tertiary))',
}

/** Job families on the staff share bar. */
export const FAMILY_FILL: Record<JobFamily, string> = {
  teaching: 'bg-[rgb(var(--chart-cat-3))]',
  leadership: 'bg-[rgb(var(--chart-cat-2))]',
  office: 'bg-[rgb(var(--chart-cat-1))]',
  care: 'bg-[rgb(var(--chart-cat-4))]',
}
