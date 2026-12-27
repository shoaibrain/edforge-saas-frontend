/**
 * Choice controls for People forms: a segmented radio group for two to five
 * short options, and pill ChoiceChips with an icon for longer lists (jobs,
 * statuses). Never a grid of equal option cards.
 */
import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@edforge/ui'
import { SOFT, type Tone } from './tones'

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:ring-offset-1'

export function Segmented<T extends string>({ label, value, options, onChange, labelId }: {
  label?: string
  labelId?: string
  value: T | undefined
  options: ReadonlyArray<{ value: T; label: ReactNode }>
  onChange: (value: T) => void
}) {
  return (
    <span role="radiogroup" aria-label={labelId ? undefined : label} aria-labelledby={labelId} className="inline-flex flex-wrap gap-1 self-start rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
      {options.map((o) => {
        const on = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex h-9 touch:h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm',
              on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]',
              FOCUS,
            )}
          >
            {o.label}
          </button>
        )
      })}
    </span>
  )
}

/** A pill with an icon; on = the tint ring and soft fill, with a tick. */
export function ChoiceChip({ on, tone, icon, children, onClick, role = 'radio', ink = false, disabled = false }: {
  on: boolean
  tone: Tone
  /** Picked in the neutral ink tone instead of the tint: for Left statuses, which aren't a "go" choice. */
  ink?: boolean
  icon: ReactNode
  children: ReactNode
  onClick: () => void
  role?: 'radio' | 'checkbox'
  /** Shown but not changeable here (a picked chip keeps its tick; the others fade). */
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={on}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'group inline-flex h-10 items-center gap-2 rounded-full border pr-3.5 text-sm transition-[transform,box-shadow] duration-150 motion-reduce:transform-none',
        icon ? 'pl-1' : 'pl-3.5',
        disabled ? 'cursor-not-allowed' : 'hover:-translate-y-px hover:shadow-sm',
        disabled && !on && 'opacity-50',
        on && ink
          ? 'border-transparent bg-[rgb(var(--background-tertiary))] font-semibold text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_1.5px_rgb(var(--text-primary))]'
          : on
          ? 'border-transparent bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))] shadow-[inset_0_0_0_1.5px_rgb(var(--tint))]'
          : 'border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))]',
        FOCUS,
      )}
    >
      {icon && (
        <span className={cn('grid h-8 w-8 place-items-center rounded-full transition-transform duration-200 motion-reduce:transform-none [&_svg]:h-4.5 [&_svg]:w-4.5', !disabled && 'group-hover:-rotate-6 group-hover:scale-105', on ? (ink ? 'bg-[rgb(var(--text-primary))]' : 'bg-[rgb(var(--tint-ink))]') + ' text-[rgb(var(--background-secondary))]' : SOFT[tone])} aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
      {on && <Check className="h-4 w-4" aria-hidden="true" />}
    </button>
  )
}
