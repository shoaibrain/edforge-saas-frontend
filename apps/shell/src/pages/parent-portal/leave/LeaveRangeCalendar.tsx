/**
 * The child's school calendar with the asked days drawn on it (student leave,
 * gap 3). Days in the range are tint-soft with the first and last outlined; a
 * closed day inside the range stays hollow, dashed and struck, because it isn't
 * counted. One month at a time, in the school's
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

export function shift({ year, month }: MonthRef, by: number): MonthRef {
  const index = year * 12 + (month - 1) + by
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

export function adMatrix({ year, month }: MonthRef, weekStartsOn: number): CalendarCell[][] {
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
    'grid h-10 w-10 flex-none place-items-center rounded-full text-[rgb(var(--tint))] hover:bg-[rgb(var(--background-tertiary))]',
    focusRingInset,
  )
  const head = Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7)

  return (
    <div className="rounded-xl border border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))] px-1.5 pb-2 pt-1.5" role="group" aria-label={t('leave.calendarLabel', { month: monthName(month) })}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={nav} aria-label={monthName(prev)} onClick={() => onMonthChange(prev)}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <p className="m-0 text-center text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">
          {monthName(month)}
          {adSpan && <span className="ms-1.5 text-phone-footnote font-normal text-[rgb(var(--text-tertiary))]">{adSpan}</span>}
        </p>
        <button type="button" className={nav} aria-label={monthName(next)} onClick={() => onMonthChange(next)}>
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs font-semibold text-[rgb(var(--text-secondary))]" aria-hidden="true">
        {head.map((w) => (
          <span key={w} className="pb-1 pt-0.5">
            {weekdayName(w, language, 'short')}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {weeks.flat().map((cell) => {
          if (!cell.inMonth) {
            return (
              <span key={cell.ad} aria-hidden="true" className="grid min-h-11 place-items-center text-phone-subhead text-[rgb(var(--text-tertiary))]">
                {n(cell.bs.day)}
              </span>
            )
          }
          const shut = closedOn(cell.ad, schoolDays, closed)
          const inRange = !!range && cell.ad >= range.from && cell.ad <= range.to
          const over = inRange && !!lastAllowed && cell.ad > lastAllowed
          const start = inRange && cell.ad === range!.from
          const end = inRange && cell.ad === range!.to
          const hollow = inRange && (!!shut || over)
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
                'relative flex min-h-11 flex-col items-center justify-center py-0.5 tabular-nums disabled:cursor-default',
                focusRingInset,
                inRange && !hollow && 'bg-[rgb(var(--tint-soft))]',
                hollow && 'rounded-[10px] outline-dashed outline-[1.5px] -outline-offset-[3px] outline-[rgb(var(--border-primary))]',
                start && !hollow && 'rounded-s-[10px] shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]',
                end && !hollow && 'rounded-e-[10px] shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]',
              )}
            >
              <b
                className={cn(
                  'text-phone-subhead leading-5',
                  inRange && !hollow ? 'font-semibold text-[rgb(var(--tint-ink))]' : shut || hollow ? 'font-normal text-[rgb(var(--text-secondary))]' : 'font-medium text-[rgb(var(--text-primary))]',
                  cell.ad === today && 'underline decoration-2 underline-offset-[3px]',
                )}
              >
                {n(cell.bs.day)}
              </b>
              {bs && (
                <small className={cn('text-2xs leading-3.5', inRange && !hollow ? 'text-[rgb(var(--tint-ink))]' : hollow ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-tertiary))]')}>
                  {n(Number(cell.ad.slice(8, 10)))}
                </small>
              )}
              {hollow && <span aria-hidden="true" className="absolute inset-x-[22%] top-1/2 h-[1.5px] -rotate-[24deg] bg-[rgb(var(--text-tertiary))]" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
