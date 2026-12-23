import { cn, focusRing } from '../../../utils'

const BASE = cn(
  'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md border-0 px-4 text-sm font-semibold leading-5.5 transition-[background-color,color,transform] duration-150 active:scale-[.96] motion-reduce:active:scale-100 [&_svg]:size-4.5',
  focusRing,
)

/** The desktop head's jobs (the kit's `.ef-btn`): the quiet one gray, the record's one job filled, Back plain. */
export const recordButton = {
  gray: cn(BASE, 'bg-background-tertiary text-text-primary hover:brightness-[.97]'),
  plain: cn(BASE, 'bg-transparent text-[rgb(var(--tint))] hover:bg-tint-soft hover:text-tint-ink'),
  filled: cn(BASE, 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] hover:brightness-[.97]'),
} as const
