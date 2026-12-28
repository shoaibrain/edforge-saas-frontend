/**
 * The segmented control (`.ef-seg`, kit/bundle.css): one choice among a few,
 * as radios. The chosen segment lifts onto the elevated ground. The arrows
 * move the choice (WAI-ARIA radio group), so page-wide arrow keys leave it alone.
 * `pressed` draws it as toggle buttons instead, where a frame does (the roll's
 * Faces and List): a group, each button Tab-reachable and `aria-pressed`.
 */
import { useRef, type KeyboardEvent } from 'react'
import { cn, focusRingInset } from '../utils'

export interface SegmentedOption<V extends string> {
  value: V
  label: string
  /** The one-letter key that picks it (CL-6), shown in its title and aria-keyshortcuts. */
  key?: string
  /** Not reached yet: shown, and it can't be chosen. */
  disabled?: boolean
}

export interface SegmentedProps<V extends string> {
  options: readonly SegmentedOption<V>[]
  /** None is chosen while the page shows something else (the calendar's Schedule list). */
  value: V | null
  onChange: (value: V) => void
  'aria-label': string
  /** Segments size to their words (the calendar's views) instead of a 44px floor. */
  fit?: boolean
  /** Toggle buttons in a group, not radios: only where the screen's frame draws `aria-pressed`. */
  pressed?: boolean
  className?: string
  /** A `div` track only where the frame draws one: the parity check counts it as a card on a phone. */
  as?: 'div' | 'span'
}

const CHOSEN = 'bg-[rgb(var(--segment-selected))] text-text-primary shadow-chosen'

const MOVES: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

export function Segmented<V extends string>({ options, value, onChange, 'aria-label': label, fit, pressed, className, as: Track = 'span' }: SegmentedProps<V>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const chosen = options.findIndex((o) => o.value === value)
  const current = Math.max(0, chosen)
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const step = MOVES[e.key]
    const to = step ? (current + step + options.length) % options.length : e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    onChange(options[to]!.value)
    refs.current[to]?.focus()
  }
  return (
    <Track
      role={pressed ? 'group' : 'radiogroup'}
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('ef-seg relative inline-flex max-w-full flex-wrap gap-0.5 rounded-[10px] bg-background-tertiary p-0.5', className)}
    >
      {options.map((o, i) => {
        const on = i === chosen
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role={pressed ? undefined : 'radio'}
            aria-checked={pressed ? undefined : on}
            aria-pressed={pressed ? on : undefined}
            tabIndex={pressed || i === current ? 0 : -1}
            title={o.key ? `${o.label} · ${o.key}` : undefined}
            aria-keyshortcuts={o.key}
            aria-disabled={o.disabled || undefined}
            onClick={() => (o.disabled ? undefined : onChange(o.value))}
            className={cn(
              'relative min-h-9 cursor-pointer rounded-[var(--radius-sm)] border-0 bg-transparent text-sm leading-5.5 font-semibold text-text-secondary',
              fit ? 'px-3' : 'min-w-11 px-2.5',
              /* allow-arbitrary-spacing: kit/bundle.css .ef-seg button eases colour, ground and lift together over duration-fast */
              '[transition:color_var(--duration-fast)_var(--ease-out),background-color_var(--duration-fast)_var(--ease-out),box-shadow_var(--duration-fast)]',
              on && CHOSEN,
              o.disabled && 'cursor-default text-text-tertiary',
              focusRingInset,
            )}
          >
            {o.label}
          </button>
        )
      })}
    </Track>
  )
}
