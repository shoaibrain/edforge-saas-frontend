/**
 * DayPills — pick one day of the school week (#717 CAL-0, calendar spec C4,
 * C6). A radiogroup of 44px pills: short weekday over the BS day number.
 * The weekly day off shows as off and can't be chosen; today's number is an
 * inverted circle; the chosen pill has a tint ring.
 *
 * Props (contract):
 * - `days`: in display order, e.g. `schoolWeek(schoolDays)` with dates added:
 *   `{ weekday, date?: 'YYYY-MM-DD' (AD; shows its BS day), off? }`.
 * - `value`, `onChange(weekday)`: the chosen weekday (0 = Sunday … 6).
 * - `today`: today's weekday, if it is in this week.
 * - `label`: accessible name of the group, e.g. "Day".
 *
 * Keyboard: arrows move and choose, skipping days off; Home/End.
 */
import { useRef, type KeyboardEvent } from 'react'
import { bsOf } from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { useCalendarText } from './shared'

export interface DayPill {
  weekday: number
  date?: string
  off?: boolean
}

export interface DayPillsProps {
  days: readonly DayPill[]
  value: number
  onChange: (weekday: number) => void
  today?: number
  label: string
  className?: string
}

export function DayPills({ days, value, onChange, today, label, className }: DayPillsProps) {
  const text = useCalendarText()
  const ref = useRef<HTMLDivElement>(null)
  const open = days.filter((d) => !d.off)

  const choose = (weekday: number) => {
    onChange(weekday)
    ref.current?.querySelector<HTMLElement>(`[data-weekday="${weekday}"]`)?.focus()
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const at = open.findIndex((d) => d.weekday === value)
    const target =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? open[(at + 1) % open.length]
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? open[(at - 1 + open.length) % open.length]
          : e.key === 'Home' ? open[0]
            : e.key === 'End' ? open[open.length - 1]
              : undefined
    if (!target) return
    e.preventDefault()
    choose(target.weekday)
  }

  return (
    <div ref={ref} role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={cn('flex gap-1.5', className)}>
      {days.map((d) => {
        const checked = !d.off && d.weekday === value
        const bs = d.date ? bsOf(d.date) : null
        const isToday = d.weekday === today
        return (
          <button
            key={d.weekday}
            type="button"
            role="radio"
            data-weekday={d.weekday}
            aria-checked={checked}
            aria-disabled={d.off || undefined}
            aria-label={[text.weekday(d.weekday, 'long'), bs && text.n(bs.day), d.off && text.t('dayOff', 'Off')].filter(Boolean).join(' ')}
            tabIndex={checked || (!open.some((o) => o.weekday === value) && d === open[0]) ? 0 : -1}
            onClick={() => !d.off && choose(d.weekday)}
            className={cn(
              'flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-1 py-1.5',
              d.off ? 'cursor-default' : 'bg-[rgb(var(--background-secondary))]',
              checked ? 'border-[rgb(var(--cal-selected-ring))]' : 'border-transparent',
              focusRingInset,
            )}
          >
            <span className={cn('text-xs font-medium', d.off ? 'text-[rgb(var(--cal-day-off-text))]' : 'text-[rgb(var(--text-primary))]')}>
              {text.weekday(d.weekday)}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                'flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-base font-semibold tabular-nums',
                isToday && !d.off
                  ? 'bg-[rgb(var(--cal-today))] text-[rgb(var(--cal-on-today))]'
                  : d.off
                    ? 'text-[rgb(var(--cal-day-off-text))]'
                    : 'text-[rgb(var(--text-primary))]',
              )}
            >
              {d.off && !bs ? text.t('dayOff', 'Off') : bs ? text.n(bs.day) : ''}
            </span>
          </button>
        )
      })}
    </div>
  )
}
