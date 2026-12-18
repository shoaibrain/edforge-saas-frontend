import { cn, focusRing } from '../../utils'

const BASE = cn(
  'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-md)] px-4 text-sm font-semibold transition-[background-color,color,transform] duration-150 active:scale-[.96] motion-reduce:active:scale-100 [&_svg]:size-4',
  focusRing,
)

/** The review kit's `.ef-btn` kinds the states draw themselves: Try again (gray), Back (plain). */
export const stateButton = {
  gray: cn(BASE, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] hover:brightness-[.97]'),
  plain: cn(BASE, 'bg-transparent text-[rgb(var(--tint))] hover:bg-[rgb(var(--tint-soft))] hover:text-[rgb(var(--tint-ink))]'),
} as const
