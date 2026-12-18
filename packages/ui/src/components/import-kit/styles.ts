import { cn, focusRing } from '../../utils'

export const card = 'rounded-[16px] bg-[rgb(var(--background-secondary))] shadow-raised'

const button = cn(
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-[12px] px-4 text-sm font-semibold whitespace-nowrap',
  'transition-[background-color,color,transform] duration-150 active:scale-[.96] motion-reduce:active:scale-100',
  'disabled:cursor-not-allowed disabled:opacity-45',
  focusRing,
)

export const buttons = {
  filled: cn(button, 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-pressed))]'),
  gray: cn(button, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] hover:brightness-[.97]'),
  plain: cn(button, 'bg-transparent text-[rgb(var(--tint))] hover:bg-[rgb(var(--tint-soft))] hover:text-[rgb(var(--tint-ink))]'),
} as const

export const sectionTitle = 'ef-display m-0 px-1 text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))]'

export const tile = 'grid shrink-0 place-items-center bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]'
