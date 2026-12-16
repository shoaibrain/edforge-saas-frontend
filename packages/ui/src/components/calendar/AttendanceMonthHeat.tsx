/**
 * AttendanceMonthHeat: the attendance month as a CalendarGrid heat grid (#1166).
 *
 * Replaces the hand-rolled AttendanceHeatmap and the portal's PortalCalendarGrid.
 * Takes the same per-day data (`HeatmapDay`, Gregorian month) and renders the
 * 44 px heat cells with a month name at 17/600 beside the month arrows.
 * Every state is a word in the legend and in the spoken label, never colour alone.
 * Keyboard (#1209): one tab stop; arrows move a day or a week and turn the month at its
 * edges, Home/End go to the week's ends, Page Up/Page Down change month.
 */
import { useMemo, type HTMLAttributes } from 'react'
import { adToBS, type CalendarCell } from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { CalendarGrid, type HeatState } from './CalendarGrid'

export type HeatmapStatus = 'present' | 'absent' | 'late' | 'excused' | 'holiday' | 'weekend' | 'future' | 'none'

export interface HeatmapDay {
  date: string // ISO date string (YYYY-MM-DD)
  dayNumber: number
  status: HeatmapStatus
  isToday?: boolean
}

export interface AttendanceMonthHeatProps extends HTMLAttributes<HTMLDivElement> {
  /** Current year + month (YYYY-MM) */
  yearMonth: string
  days: HeatmapDay[]
  onMonthChange: (yearMonth: string) => void
  /** Month display label, e.g. "April 2026" */
  monthLabel: string
  /** First day of week (0 = Sunday, 1 = Monday) */
  weekStartsOn?: 0 | 1
  /** Weekdays shown in tertiary ink (0 = Sunday … 6 = Saturday). */
  daysOff?: readonly number[]
  /** Spoken names per status; defaults to English. */
  statusLabels?: Partial<Record<HeatmapStatus, string>>
  previousLabel?: string
  nextLabel?: string
}

const DEFAULT_LABELS: Record<HeatmapStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  excused: 'Excused',
  holiday: 'Holiday',
  weekend: 'Weekend',
  future: 'Upcoming',
  none: 'Not marked yet',
}

const LEGEND: HeatmapStatus[] = ['present', 'absent', 'late', 'excused', 'holiday', 'none']

const pad = (n: number) => String(n).padStart(2, '0')

function shiftMonth(ym: string, by: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
}

/** The heat state for a status. Late and excused count as present (marked, attended). */
export function heatStateOf(status: HeatmapStatus): HeatState | undefined {
  if (status === 'present' || status === 'late' || status === 'excused') return 'present'
  if (status === 'absent') return 'absent'
  if (status === 'none') return 'none'
  return undefined
}

/** Weeks of CalendarCell for a Gregorian month, padded with out-of-month days. */
export function gregorianMonthCells(yearMonth: string, weekStartsOn = 0): CalendarCell[] {
  const [y, m] = yearMonth.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1, 1))
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const lead = (first.getUTCDay() - weekStartsOn + 7) % 7
  const total = Math.ceil((lead + daysInMonth) / 7) * 7
  const cells: CalendarCell[] = []
  for (let i = 0; i < total; i++) {
    const d = new Date(Date.UTC(y, m - 1, 1 - lead + i))
    const ad = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
    cells.push({
      ad,
      bs: adToBS(ad) ?? { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() },
      inMonth: d.getUTCMonth() === m - 1,
      weekday: d.getUTCDay(),
    })
  }
  return cells
}

function Arrow({ dir, label, onClick }: { dir: 'prev' | 'next'; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        'flex h-11 w-11 items-center justify-center rounded-full text-[rgb(var(--tint))]',
        'active:bg-[rgb(var(--background-tertiary))]',
        focusRingInset,
      )}
    >
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d={dir === 'prev' ? 'M15.75 19.5 8.25 12l7.5-7.5' : 'm8.25 4.5 7.5 7.5-7.5 7.5'} />
      </svg>
    </button>
  )
}

export function AttendanceMonthHeat({
  className,
  yearMonth,
  days,
  onMonthChange,
  monthLabel,
  weekStartsOn = 0,
  daysOff = [6],
  statusLabels,
  previousLabel = 'Previous month',
  nextLabel = 'Next month',
  ...props
}: AttendanceMonthHeatProps) {
  const labels = { ...DEFAULT_LABELS, ...statusLabels }
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days])
  const cells = useMemo(() => gregorianMonthCells(yearMonth, weekStartsOn), [yearMonth, weekStartsOn])
  const today = days.find((d) => d.isToday)?.date

  return (
    <div className={cn('@container', className)} {...props}>
      <div className="mb-2 flex items-center justify-between">
        <Arrow dir="prev" label={previousLabel} onClick={() => onMonthChange(shiftMonth(yearMonth, -1))} />
        <span className="text-phone-body font-semibold text-[rgb(var(--text-primary))]">{monthLabel}</span>
        <Arrow dir="next" label={nextLabel} onClick={() => onMonthChange(shiftMonth(yearMonth, 1))} />
      </div>
      <CalendarGrid
        days={cells}
        density="heat"
        numeral="ad"
        label={monthLabel}
        today={today}
        daysOff={daysOff}
        onPage={(direction) => onMonthChange(shiftMonth(yearMonth, direction))}
        heat={(c) => {
          const d = c.inMonth ? byDate.get(c.ad) : undefined
          return d ? heatStateOf(d.status) : undefined
        }}
        closed={(c) => byDate.get(c.ad)?.status === 'holiday'}
        dayLabel={(c) => {
          const d = c.inMonth ? byDate.get(c.ad) : undefined
          const date = `${c.ad.slice(-2).replace(/^0/, '')} ${monthLabel}`
          return d ? `${date}: ${labels[d.status]}` : date
        }}
      />
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {LEGEND.map((status) => (
          <li key={status} className="text-phone-footnote text-[rgb(var(--text-secondary))]">
            {labels[status]}
          </li>
        ))}
      </ul>
    </div>
  )
}
