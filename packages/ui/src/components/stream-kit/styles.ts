import { cn, focusRing } from '../../utils'

export const card = 'rounded-[16px] bg-[rgb(var(--background-secondary))] shadow-raised'

const button = cn(
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-[12px] px-4 text-sm leading-[22px] font-semibold whitespace-nowrap',
  'transition-[background-color,color,transform] duration-150 active:scale-[.96] motion-reduce:active:scale-100',
  'disabled:cursor-not-allowed disabled:opacity-45',
  focusRing,
)

export const buttons = {
  filled: cn(button, 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-pressed))]'),
  gray: cn(button, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] hover:brightness-[.97]'),
  plain: cn(button, 'bg-transparent text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--tint-soft))]'),
  /** A job pill: an icon and the result it gives ("Message parents"). */
  job: cn(
    'inline-flex min-h-9 items-center gap-2 rounded-full bg-[rgb(var(--background-tertiary))] ps-3 pe-3.5 text-sm leading-[22px] font-medium whitespace-nowrap text-[rgb(var(--text-primary))]',
    'transition-transform duration-150 hover:brightness-[.97] active:scale-[.96] motion-reduce:active:scale-100',
    focusRing,
  ),
} as const

export const sectionTitle = 'ef-display m-0 text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))]'

export const muted = 'text-[rgb(var(--text-secondary))]'
export const faint = 'text-[rgb(var(--text-tertiary))]'
