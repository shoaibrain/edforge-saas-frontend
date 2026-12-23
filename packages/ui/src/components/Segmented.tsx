/**
 * The segmented control (`.ef-seg`, kit/bundle.css): one choice among a few,
 * as radios. The chosen segment lifts onto the elevated ground. The arrows
 * move the choice (WAI-ARIA radio group), so page-wide arrow keys leave it alone.
 */
import { useRef, type KeyboardEvent } from 'react'
import { cn, focusRingInset } from '../utils'

export interface SegmentedOption<V extends string> {
  value: V
  label: string
  /** The one-letter key that picks it (CL-6), shown in its title and aria-keyshortcuts. */
  key?: string
}

export interface SegmentedProps<V extends string> {
  options: readonly SegmentedOption<V>[]
  /** None is chosen while the page shows something else (the calendar's Schedule list). */
  value: V | null
  onChange: (value: V) => void
  'aria-label': string
  /** Segments size to their words (the calendar's views) instead of a 44px floor. */
  fit?: boolean
  className?: string
}

// guardrail-allow style/colour-literal: kit/bundle.css .ef-seg adds this exact 0 1px 2px lift over --shadow-raised, and no token carries it
const CHOSEN = 'bg-background-elevated text-text-primary shadow-[var(--shadow-raised),0_1px_2px_rgba(0,0,0,.08)]'

const MOVES: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

export function Segmented<V extends string>({ options, value, onChange, 'aria-label': label, fit, className }: SegmentedProps<V>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const chosen = options.findIndex((o) => o.value === value)
  const current = Math.max(0, chosen)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = MOVES[e.key]
    const to = step ? (current + step + options.length) % options.length : e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    onChange(options[to]!.value)
    refs.current[to]?.focus()
  }
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('relative inline-flex gap-0.5 rounded-[10px] bg-background-tertiary p-0.5', className)}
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
            role="radio"
            aria-checked={on}
            tabIndex={i === current ? 0 : -1}
            title={o.key ? `${o.label} · ${o.key}` : undefined}
            aria-keyshortcuts={o.key}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative h-9 cursor-pointer rounded-[var(--radius-sm)] border-0 bg-transparent text-sm font-semibold text-text-secondary',
              fit ? 'px-3' : 'min-w-11 px-2.5',
              /* allow-arbitrary-spacing: kit/bundle.css .ef-seg button eases colour, ground and lift together over duration-fast */
              '[transition:color_var(--duration-fast)_var(--ease-out),background-color_var(--duration-fast)_var(--ease-out),box-shadow_var(--duration-fast)]',
              on && CHOSEN,
              focusRingInset,
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
