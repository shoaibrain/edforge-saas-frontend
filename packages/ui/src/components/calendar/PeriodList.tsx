/**
 * PeriodList — one day of a timetable as rows (#717 CAL-0, calendar spec C4,
 * C6, C7). A row is a period: start time, number, subject, teacher · room.
 * Breaks are quiet full rows. Now: the number becomes a ring filling with the
 * elapsed time and the row ends with "25 min left"; earlier rows are muted.
 *
 * Props (contract):
 * - `rows`: `periodDay(sections, periods, weekday)` from `@edforge/date-utils`.
 * - `now`: `nowPeriod(rows, now, timeZone)`, or null/undefined when not today.
 * - `onRowPress(row)`: makes period rows buttons (C5's sheet).
 * - `detail(row)`: the second line; defaults to "teacher · room".
 * - `label`: accessible name of the list.
 */
import type { ReactNode } from 'react'
import type { ClassPeriodRow, NowPeriod, PeriodRow } from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { breakName, useCalendarText } from './shared'

export interface PeriodListProps {
  rows: readonly PeriodRow[]
  now?: NowPeriod<PeriodRow> | null
  onRowPress?: (row: ClassPeriodRow) => void
  detail?: (row: ClassPeriodRow) => ReactNode
  label?: string
  className?: string
}

function NowRing({ value, elapsed }: { value: string; elapsed: number }) {
  const r = 17
  const c = 2 * Math.PI * r
  return (
    <span data-now-ring="" className="relative flex h-10 w-10 shrink-0 items-center justify-center">
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="20" cy="20" r={r} fill="none" strokeWidth="3" className="stroke-[rgb(var(--cal-track))]" />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(Math.max(elapsed, 0), 1))}
          className="stroke-[rgb(var(--cal-now))]"
        />
      </svg>
      <span
        className="flex h-7 w-7 items-center justify-center rounded-full bg-[rgb(var(--cal-now))] text-sm font-semibold text-[rgb(var(--cal-on-now))]"
      >
        {value}
      </span>
    </span>
  )
}

export function PeriodList({ rows, now, onRowPress, detail, label, className }: PeriodListProps) {
  const text = useCalendarText()
  return (
    <ul aria-label={label} className={cn('overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))]', className)}>
      {rows.map((row, index) => {
        const time = (
          <span className="w-20 shrink-0 text-sm tabular-nums text-[rgb(var(--text-secondary))]">{text.clockLabel(row.startTime)}</span>
        )
        const divider = index > 0 ? 'border-t border-[rgb(var(--cal-separator))]' : ''
        if (row.kind === 'break') {
          return (
            <li
              key={row.periodId}
              data-break=""
              className={cn('flex items-center gap-4 bg-[rgb(var(--cal-break))] px-4 py-2 text-sm text-[rgb(var(--text-secondary))]', divider)}
            >
              {time}
              <span>
                {breakName(row, text)} · {text.minutes(row.minutes)}
              </span>
            </li>
          )
        }
        const isNow = now?.row.periodId === row.periodId
        const past = !!now && index < now.index
        const free = row.sections.length === 0
        const clash = row.sections.length > 1
        const first = row.sections[0]
        const content = (
          <>
            {time}
            {isNow ? (
              <NowRing value={text.n(row.number)} elapsed={now.elapsed} />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[rgb(var(--cal-track))] text-sm font-semibold text-[rgb(var(--text-secondary))]">
                  {text.n(row.number)}
                </span>
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  'block truncate text-base',
                  free ? 'font-normal' : 'font-semibold',
                  free || past ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]',
                )}
              >
                {free ? text.t('free', 'Free') : row.sections.map((s) => s.subject).join(' · ')}
              </span>
              {clash ? (
                <span className="block text-sm text-[rgb(var(--cal-clash))]">
                  {text.t('clash', 'Clash')}
                </span>
              ) : first ? (
                <span className="block truncate text-sm text-[rgb(var(--text-secondary))]">
                  {detail ? detail(row) : [first.teacher, first.room].filter(Boolean).join(' · ')}
                </span>
              ) : null}
            </span>
            {isNow && (
              <span className="shrink-0 text-sm font-semibold text-[rgb(var(--text-primary))]">{text.minLeft(now.minutesLeft)}</span>
            )}
          </>
        )
        const rowClass = 'flex w-full items-center gap-3 px-4 py-2.5 text-start'
        return (
          <li key={row.periodId} aria-current={isNow ? 'time' : undefined} className={divider}>
            {onRowPress ? (
              <button type="button" onClick={() => onRowPress(row)} className={cn(rowClass, 'min-h-14', focusRingInset)}>
                <span className="sr-only">{text.t('periodN', 'Period {{n}}', { n: text.n(row.number) })}</span>
                {content}
              </button>
            ) : (
              <div className={cn(rowClass, 'min-h-14')}>
                <span className="sr-only">{text.t('periodN', 'Period {{n}}', { n: text.n(row.number) })}</span>
                {content}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
