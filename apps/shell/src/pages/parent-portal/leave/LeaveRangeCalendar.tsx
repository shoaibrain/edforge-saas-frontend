/**
 * The child's school calendar with the asked days drawn on it (student leave,
 * gap 3). Days in the range are tint-filled; a closed day inside the range
 * stays hollow, because it isn't counted. One month at a time, in the school's
 * calendar (Bikram Sambat first, the AD day small beneath), with ‹ › to move.
 * The first press starts the range, the second ends it.
 */
import { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  adMonthShort,
  bsMonthMatrix,
  bsMonthName,
  localDigits,
  weekdayName,
  type CalendarCell,
} from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@/lib/utils'
import { focusRingInset } from '@edforge/ui'
import { closedOn, type ClosedDays, type MonthRef } from './leave-days'


export interface LeaveRangeCalendarProps {
  month: MonthRef
  onMonthChange: (next: MonthRef) => void
  range: { from: string; to: string } | null
  onPick?: (day: string) => void
  today: string
  bs: boolean
  schoolDays: readonly number[]
  closed: ClosedDays
  weekStartsOn?: number
  language: string
  /** Days after this one are past the 31-day cap: drawn struck. */
  lastAllowed?: string
}

const pad = (n: number) => String(n).padStart(2, '0')

function shift({ year, month }: MonthRef, by: number): MonthRef {
  const index = year * 12 + (month - 1) + by
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

function adMatrix({ year, month }: MonthRef, weekStartsOn: number): CalendarCell[][] {
  const first = new Date(Date.UTC(year, month - 1, 1))
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const lead = (first.getUTCDay() - weekStartsOn + 7) % 7
  const total = Math.ceil((lead + days) / 7) * 7
  const weeks: CalendarCell[][] = []
  for (let i = 0; i < total; i++) {
    const at = new Date(Date.UTC(year, month - 1, 1 + i - lead))
    const ad = `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`
    if (i % 7 === 0) weeks.push([])
    weeks[weeks.length - 1].push({
      bs: { year: at.getUTCFullYear(), month: at.getUTCMonth() + 1, day: at.getUTCDate() },
      ad,
      inMonth: i >= lead && i < lead + days,
      weekday: at.getUTCDay(),
    })
  }
  return weeks
}

export function LeaveRangeCalendar({
  month,
  onMonthChange,
  range,
  onPick,
  today,
  bs,
  schoolDays,
  closed,
  weekStartsOn = 0,
  language,
  lastAllowed,
}: LeaveRangeCalendarProps) {
  const { t } = useTranslation('portal')
  const weeks = useMemo(() => (bs ? bsMonthMatrix(month.year, month.month, weekStartsOn) : adMatrix(month, weekStartsOn)), [bs, month, weekStartsOn])
  const n = (v: number | string) => localDigits(String(v), language)
  const monthName = (m: MonthRef) =>
    bs ? `${bsMonthName(m.month, language)} ${n(m.year)}` : new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(m.year, m.month - 1, 1)))
  const inMonth = weeks.flat().filter((c) => c.inMonth)
  const adSpan =
    bs && inMonth.length
      ? (() => {
          const a = Number(inMonth[0].ad.slice(5, 7))
          const b = Number(inMonth[inMonth.length - 1].ad.slice(5, 7))
          return a === b ? adMonthShort(a, language) : `${adMonthShort(a, language)}–${adMonthShort(b, language)}`
        })()
      : null
  const prev = shift(month, -1)
  const next = shift(month, 1)
  const nav = cn(
    'grid h-11 w-11 flex-none place-items-center rounded-full text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]',
    focusRingInset,
  )
  const head = Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7)

  return (
    <div className="rounded-2xl bg-[rgb(var(--background-secondary))] p-2" role="group" aria-label={t('leave.calendarLabel', { month: monthName(month) })}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={nav} aria-label={monthName(prev)} onClick={() => onMonthChange(prev)}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <p className="m-0 text-center text-base font-semibold text-[rgb(var(--text-primary))]">
          {monthName(month)}
          {adSpan && <span className="ms-1.5 text-sm font-normal text-[rgb(var(--text-secondary))]">{adSpan}</span>}
        </p>
        <button type="button" className={nav} aria-label={monthName(next)} onClick={() => onMonthChange(next)}>
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-1 grid grid-cols-7 text-center text-xs font-medium text-[rgb(var(--text-secondary))]" aria-hidden="true">
        {head.map((w) => (
          <span key={w} className="py-1">
            {weekdayName(w, language, 'short')}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {weeks.flat().map((cell) => {
          if (!cell.inMonth) {
            return (
              <span key={cell.ad} aria-hidden="true" className="grid h-12 place-items-center text-sm text-[rgb(var(--text-tertiary))] opacity-60">
                {n(cell.bs.day)}
              </span>
            )
          }
          const shut = closedOn(cell.ad, schoolDays, closed)
          const inRange = !!range && cell.ad >= range.from && cell.ad <= range.to
          const over = inRange && !!lastAllowed && cell.ad > lastAllowed
          const start = inRange && cell.ad === range!.from
          const end = inRange && cell.ad === range!.to
          const said = [
            `${weekdayName(cell.weekday, language)} ${n(cell.bs.day)} ${bs ? bsMonthName(cell.bs.month, language) : ''}`.trim(),
            shut ? shut.name ?? t('leave.schoolClosed') : null,
            inRange ? (over ? t('leave.pastLimit') : shut ? t('leave.notCounted') : t('leave.asked')) : null,
          ]
            .filter(Boolean)
            .join(', ')
          return (
            <button
              key={cell.ad}
              type="button"
              aria-pressed={inRange}
              aria-label={said}
              aria-current={cell.ad === today ? 'date' : undefined}
              disabled={!onPick}
              onClick={() => onPick?.(cell.ad)}
              className={cn(
                'relative flex h-12 flex-col items-center justify-center text-base tabular-nums disabled:cursor-default',
                focusRingInset,
                inRange && !shut && !over && 'bg-[rgb(var(--tint))] font-semibold text-[rgb(var(--action-primary-fg))]',
                inRange && (shut || over) && 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--text-secondary))]',
                !inRange && shut && 'text-[rgb(var(--text-tertiary))]',
                !inRange && !shut && 'text-[rgb(var(--text-primary))]',
                over && 'line-through',
                start && 'rounded-s-full',
                end && 'rounded-e-full',
                !inRange && 'rounded-full',
                cell.ad === today && !inRange && 'font-semibold text-[rgb(var(--tint-ink))]',
              )}
            >
              <span>{n(cell.bs.day)}</span>
              {bs && <small className={cn('text-xs leading-none', inRange && !shut && !over ? 'opacity-80' : 'text-[rgb(var(--text-tertiary))]')}>{n(Number(cell.ad.slice(8, 10)))}</small>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
