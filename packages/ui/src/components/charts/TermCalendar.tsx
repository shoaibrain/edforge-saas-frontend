import type { ReactNode } from 'react'
import { cn } from '../../utils'

export type TermDayState = 'present' | 'absent' | 'late' | 'closed' | 'upcoming' | 'none'

export interface TermDay {
  /** ISO date, used as the key. */
  date: string
  state: TermDayState
  /** Read by screen readers and shown on hover, e.g. "Sun 3 Poush: absent". */
  label: string
  isToday?: boolean
}

export interface TermCalendarProps {
  /** One row per school week, each with one cell per school day (null where the term had no such day). */
  weeks: ReadonlyArray<ReadonlyArray<TermDay | null>>
  /** Column headings, one per school day, e.g. ["Sun", "Mon", …]. */
  dayLabels: readonly string[]
  /** Row headings, e.g. "Week 1". */
  weekLabel: (index: number) => string
  /** Heading of the week column, read by screen readers, e.g. "Week". */
  weekHeading: string
  /** Names of the states in the legend. Only states that occur are listed. */
  legend: Partial<Record<TermDayState, string>>
  /** One plain sentence, e.g. "Missed 4 days this term, 2 of them in Mangsir". */
  summary: ReactNode
  /** Names today for screen readers, e.g. (label) => `Today, ${label}`. */
  todayLabel?: (label: string) => string
  /** Shown instead of the calendar when there are no weeks. */
  empty?: ReactNode
  className?: string
}

/**
 * The term day by day: present is a filled dot, absent a hollow ring, late a
 * half dot, a closed day a dash, and days to come a faint dot. Each state has
 * its own shape, so nothing is told by colour alone; today carries a ring.
 */
export function TermCalendar({ weeks, dayLabels, weekLabel, weekHeading, legend, summary, todayLabel = (l) => `Today, ${l}`, empty, className }: TermCalendarProps) {
  if (weeks.length === 0) return <>{empty ?? null}</>
  const seen = new Set<TermDayState>()
  for (const w of weeks) for (const d of w) if (d) seen.add(d.state)
  const order: TermDayState[] = ['present', 'late', 'absent', 'closed', 'upcoming']

  return (
    <figure className={cn('space-y-3', className)}>
      <figcaption className="text-sm text-[rgb(var(--text-secondary))]">{summary}</figcaption>
      <div className="overflow-x-auto">
        <table className="w-full max-w-xl border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th scope="col" className="sr-only">{weekHeading}</th>
              {dayLabels.map((d) => (
                <th key={d} scope="col" className="font-medium text-[rgb(var(--text-tertiary))]">{d}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, wi) => (
              <tr key={wi}>
                <th scope="row" className="whitespace-nowrap pr-2 text-left font-normal text-[rgb(var(--text-tertiary))]">{weekLabel(wi)}</th>
                {dayLabels.map((_, di) => {
                  const day = week[di] ?? null
                  return (
                    <td key={di} className="text-center">
                      {day ? <Mark day={day} todayLabel={todayLabel} /> : <span className="sr-only">-</span>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-secondary))]" aria-hidden="true">
        {order.filter((s) => seen.has(s) && legend[s]).map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <Glyph state={s} />
            {legend[s]}
          </li>
        ))}
      </ul>
    </figure>
  )
}

function Mark({ day, todayLabel }: { day: TermDay; todayLabel: (label: string) => string }) {
  const label = day.isToday ? todayLabel(day.label) : day.label
  return (
    <span
      title={label}
      aria-current={day.isToday ? 'date' : undefined}
      className={cn(
        'mx-auto flex h-7 w-7 items-center justify-center rounded-full',
        day.isToday && 'ring-2 ring-[rgb(var(--text-primary))]',
      )}
    >
      <Glyph state={day.state} />
      <span className="sr-only">{label}</span>
    </span>
  )
}

function Glyph({ state }: { state: TermDayState }) {
  switch (state) {
    case 'present':
      return <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[rgb(var(--tint))]" />
    case 'absent':
      return <span aria-hidden="true" className="h-3 w-3 rounded-full border-2 border-[rgb(var(--state-danger-fg))]" />
    case 'late':
      return <span aria-hidden="true" className="h-3 w-3 rounded-full border-2 border-[rgb(var(--state-warning-fg))] bg-[linear-gradient(90deg,rgb(var(--state-warning-fg))_50%,transparent_50%)]" />
    case 'closed':
      return <span aria-hidden="true" className="h-0.5 w-3 rounded-full bg-[rgb(var(--text-tertiary))]" />
    case 'upcoming':
      return <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--border-primary))]" />
    default:
      return null
  }
}
