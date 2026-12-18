import { cn, focusRing } from '@edforge/ui'

export const card = 'rounded-[16px] bg-[rgb(var(--background-secondary))] shadow-raised'

const button = cn(
  'inline-flex min-h-10 touch:min-h-11 items-center justify-center gap-2 rounded-[12px] px-4 text-sm font-semibold whitespace-nowrap',
  'transition-[background-color,color,transform] duration-150 active:scale-[.96] motion-reduce:active:scale-100',
  'disabled:cursor-not-allowed disabled:opacity-45',
  focusRing,
)

export const filled = cn(button, 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-pressed))]')
export const plain = cn(button, 'bg-transparent text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--tint-soft))]')
export const gray = cn(button, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] hover:brightness-[.97]')
