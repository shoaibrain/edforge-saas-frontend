/**
 * CalendarWeekGrid — a class's week as weekday × period (#717 CAL-0, calendar
 * spec C9, C10). View mode: read-only neutral cells named by subject, breaks
 * as thin bars, "No period" hatched where a day has fewer periods (Friday's
 * set). Now: the cell inverts and a bar along its bottom fills as it passes.
 * Exported as `CalendarWeekGrid` while the classroom form's `WeekGrid`
 * (guided-form) still carries that name.
 *
 * Props (contract):
 * - `days`: `{ weekday, date?: 'YYYY-MM-DD', rows: periodDay(…, weekday) }` in
 *   display order. Columns align by period number; breaks by their place.
 * - `today`: today's weekday; its header number is inverted.
 * - `now`: `{ weekday, periodId, elapsed (0–1), minutesLeft? }`.
 * - `selected`: `{ weekday, periodId }`, drawn with the tint ring.
 * - `onCellPress(weekday, row)`: makes cells buttons, free ones included.
 * - `label`: accessible name of the grid.
 */
import type { BreakRow, ClassPeriodRow, PeriodRow } from '@edforge/date-utils'
import { bsOf } from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { breakName, useCalendarText } from './shared'

export interface WeekGridDay {
  weekday: number
  date?: string
  rows: readonly PeriodRow[]
}

export interface WeekGridNow {
  weekday: number
  periodId: string
  elapsed: number
  minutesLeft?: number
}

export interface CalendarWeekGridProps {
  days: readonly WeekGridDay[]
  today?: number
  now?: WeekGridNow | null
  selected?: { weekday: number; periodId: string } | null
  onCellPress?: (weekday: number, row: ClassPeriodRow) => void
  label: string
  className?: string
}

type AxisRow = { kind: 'period'; number: number; time: string } | { kind: 'break'; name: string }

function axisOf(days: readonly WeekGridDay[], name: (row: BreakRow) => string): AxisRow[] {
  const longest = [...days].sort((a, b) => b.rows.length - a.rows.length)[0]
  return (longest?.rows ?? []).map((row): AxisRow => {
    if (row.kind === 'break') return { kind: 'break', name: name(row) }
    return { kind: 'period', number: row.number, time: row.startTime }
  })
}

export function CalendarWeekGrid({ days, today, now, selected, onCellPress, label, className }: CalendarWeekGridProps) {
  const text = useCalendarText()
  const axis = axisOf(days, (row) => breakName(row, text))
  const columns = `auto repeat(${days.length}, minmax(0, 1fr))`
  const cellRole = onCellPress ? 'gridcell' : 'cell'

  return (
    <div role={onCellPress ? 'grid' : 'table'} aria-label={label} className={cn('grid gap-1', className)} style={{ gridTemplateColumns: columns }}>
      <div role="row" className="contents">
        <span role="columnheader" />
        {days.map((d) => {
          const bs = d.date ? bsOf(d.date) : null
          const isToday = d.weekday === today
          return (
            <span
              key={d.weekday}
              role="columnheader"
              aria-current={isToday ? 'date' : undefined}
              className="flex items-center justify-center gap-1 pb-1 text-sm font-semibold text-[rgb(var(--text-secondary))]"
            >
              {text.weekday(d.weekday)}
              {bs && (
                <span
                  className={cn('rounded-full px-1.5 tabular-nums', isToday && 'bg-[rgb(var(--cal-today))] text-[rgb(var(--cal-on-today))]')}
                >
                  {text.n(bs.day)}
                </span>
              )}
            </span>
          )
        })}
      </div>
      {axis.map((a, i) => {
        if (a.kind === 'break') {
          return (
            <div role="row" key={`b${i}`} className="contents">
              <span role="rowheader" className="pe-2 text-xs text-[rgb(var(--text-secondary))]">
                {a.name}
              </span>
              <span
                role={cellRole}
                aria-label={a.name}
                className="h-3 self-center rounded-full bg-[rgb(var(--cal-break))]"
                style={{ gridColumn: `span ${days.length}` }}
              />
            </div>
          )
        }
        return (
          <div role="row" key={a.number} className="contents">
            <span role="rowheader" className="self-center pe-2 text-sm tabular-nums text-[rgb(var(--text-secondary))]">
              <span className="sr-only">{text.t('periodN', 'Period {{n}}', { n: text.n(a.number) })} </span>
              {text.clock(a.time)}
            </span>
            {days.map((d) => {
              const row = d.rows.find((r): r is ClassPeriodRow => r.kind === 'period' && r.number === a.number)
              if (!row) {
                return (
                  <span
                    role={cellRole}
                    key={d.weekday}
                    data-no-period=""
                    className="flex min-h-11 items-center rounded-xl bg-[repeating-linear-gradient(135deg,rgb(var(--cal-track))_0_6px,transparent_6px_12px)] px-3 text-sm text-[rgb(var(--text-tertiary))]"
                  >
                    {text.t('noPeriod', 'No period')}
                  </span>
                )
              }
              const isNow = now?.weekday === d.weekday && now.periodId === row.periodId
              const isSelected = selected?.weekday === d.weekday && selected.periodId === row.periodId
              const free = row.sections.length === 0
              const clash = row.sections.length > 1
              const title = free ? text.t('free', 'Free') : row.sections.map((s) => s.subject).join(', ')
              const cellClass = cn(
                'relative flex min-h-11 w-full items-center overflow-hidden rounded-xl border-2 px-3 py-2 text-start text-sm',
                free ? 'font-normal' : 'font-semibold',
                isNow
                  ? 'bg-[rgb(var(--cal-now))] text-[rgb(var(--cal-on-now))]'
                  : isSelected
                    ? 'bg-[rgb(var(--cal-selected-fill))] text-[rgb(var(--text-primary))]'
                    : free
                      ? 'bg-[rgb(var(--cal-break))] text-[rgb(var(--text-secondary))]'
                      : 'bg-[rgb(var(--cal-surface))] text-[rgb(var(--text-primary))]',
                isSelected ? 'border-[rgb(var(--cal-selected-ring))]' : clash ? 'border-[rgb(var(--cal-clash))]' : 'border-transparent',
              )
              const body = (
                <>
                  <span className="truncate">{title}</span>
                  {isNow && (
                    <span aria-hidden="true" className="absolute inset-x-3 bottom-1.5 h-1 overflow-hidden rounded-full bg-[rgb(var(--cal-on-now)/0.3)]">
                      <span
                        data-now-bar=""
                        className="block h-full rounded-full bg-[rgb(var(--cal-on-now))]"
                        // allow-presentation-style: the bar width is the share of the period gone
                        style={{ width: `${Math.min(Math.max(now.elapsed, 0), 1) * 100}%` }}
                      />
                    </span>
                  )}
                </>
              )
              const name = [
                text.weekday(d.weekday, 'long'),
                text.t('periodN', 'Period {{n}}', { n: text.n(row.number) }),
                title,
                clash && text.t('clash', 'Clash'),
                isNow && (now.minutesLeft !== undefined ? `${text.t('now', 'Now')}, ${text.minLeft(now.minutesLeft)}` : text.t('now', 'Now')),
              ]
                .filter(Boolean)
                .join(', ')
              return (
                <span role={cellRole} key={d.weekday} aria-selected={onCellPress ? isSelected : undefined} aria-current={isNow ? 'time' : undefined}>
                  {onCellPress ? (
                    <button type="button" aria-label={name} onClick={() => onCellPress(d.weekday, row)} className={cn(cellClass, focusRingInset)}>
                      {body}
                    </button>
                  ) : (
                    <span aria-label={name} className={cellClass}>
                      {body}
                    </span>
                  )}
                </span>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
