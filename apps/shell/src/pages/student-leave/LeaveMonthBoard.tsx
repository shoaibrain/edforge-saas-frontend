/**
 * The month board beside the student-leave queue (screen "student-leave/queue",
 * the staff leave board's twin): one school month, each day with the children
 * away that day. An ask not yet decided is outlined; approved leave is filled.
 * Weekly days off and closures say "Closed". Bikram Sambat first, AD small.
 */
import { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { adMonthShort, bsMonthMatrix, bsMonthName, localDigits, weekdayName } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import type { StudentLeave } from '@edforge/api-client/school-life'
import { focusRingInset } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { closedOn, type ClosedDays, type MonthRef } from '../parent-portal/leave/leave-days'
import { adMatrix, shift } from '../parent-portal/leave/LeaveRangeCalendar'

export interface LeaveMonthBoardProps {
  month: MonthRef
  onMonthChange: (next: MonthRef) => void
  onToday: () => void
  items: readonly StudentLeave[]
  label: (leave: StudentLeave) => string
  selectedId?: string | null
  onPick: (leave: StudentLeave) => void
  today: string
  bs: boolean
  schoolDays: readonly number[]
  closed: ClosedDays
  language: string
  weekStartsOn?: number
}

export function monthTitle(m: MonthRef, bs: boolean, language: string): string {
  return bs
    ? `${bsMonthName(m.month, language)} ${localDigits(String(m.year), language)}`
    : new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(m.year, m.month - 1, 1)))
}

export function LeaveMonthBoard({ month, onMonthChange, onToday, items, label, selectedId, onPick, today, bs, schoolDays, closed, language, weekStartsOn = 0 }: LeaveMonthBoardProps) {
  const { t } = useTranslation('academics')
  const weeks = useMemo(() => (bs ? bsMonthMatrix(month.year, month.month, weekStartsOn) : adMatrix(month, weekStartsOn)), [bs, month, weekStartsOn])
  const n = (v: number | string) => localDigits(String(v), language)
  const name = (m: MonthRef) => monthTitle(m, bs, language)
  const live = items.filter((l) => l.status === 'pending' || l.status === 'approved')
  const circle = cn('grid h-11 w-11 place-items-center rounded-full bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))]', focusRingInset)
  const head = Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7)

  return (
    <div className="flex min-w-0 flex-col">
      <div className="mb-3 flex min-h-11 items-center gap-2.5">
        <button type="button" className={circle} aria-label={name(shift(month, -1))} onClick={() => onMonthChange(shift(month, -1))}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <b className="min-w-32 text-center text-lg font-semibold text-[rgb(var(--text-primary))]">{name(month)}</b>
        <button type="button" className={circle} aria-label={name(shift(month, 1))} onClick={() => onMonthChange(shift(month, 1))}>
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
        <button type="button" onClick={onToday} className={cn('min-h-9 rounded-full bg-[rgb(var(--background-secondary))] px-3.5 text-sm font-medium text-[rgb(var(--text-primary))]', focusRingInset)}>
          {t('leaveQueue.today')}
        </button>
      </div>
      <div role="grid" aria-label={name(month)} className="overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))]">
        <div role="row" className="grid grid-cols-7">
          {head.map((w) => (
            <div key={w} role="columnheader" className="px-2.5 pb-1.5 pt-2.5 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
              {weekdayName(w, language, 'short')}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {weeks.flat().map((cell, i) => {
            const shut = cell.inMonth ? closedOn(cell.ad, schoolDays, closed) : null
            const day = live.filter((l) => cell.inMonth && !shut && cell.ad >= l.fromDate && cell.ad <= l.toDate)
            const adDay = Number(cell.ad.slice(8, 10))
            const adSmall = bs ? (adDay === 1 ? `${adMonthShort(Number(cell.ad.slice(5, 7)), language)} ${n(adDay)}` : n(adDay)) : null
            return (
              <div
                key={cell.ad}
                role="gridcell"
                aria-hidden={cell.inMonth ? undefined : true}
                className={cn(
                  'flex min-h-20 flex-col gap-0.5 border-t border-[rgb(var(--separator))] px-1.5 pb-2 pt-1.5',
                  i % 7 !== 0 && 'border-s',
                  shut && 'bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_45%,rgb(var(--background-secondary)))]',
                  !cell.inMonth && 'opacity-45',
                )}
              >
                <span className={cn('flex items-baseline justify-between px-0.5 text-phone-footnote font-semibold', shut ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]')}>
                  <span className={cn(cell.ad === today && cell.inMonth && 'rounded-full bg-[rgb(var(--text-primary))] px-1.5 text-[rgb(var(--background-secondary))]')}>{n(cell.bs.day)}</span>
                  {cell.inMonth && adSmall && <small className="text-2xs font-normal text-[rgb(var(--text-tertiary))]">{adSmall}</small>}
                </span>
                {shut && <span className="px-0.5 text-xs text-[rgb(var(--text-secondary))]">{shut.name ? t('leaveQueue.closedNamed', { name: shut.name }) : t('leaveQueue.closed')}</span>}
                {day.map((l) => (
                  <button
                    key={l.leaveId}
                    type="button"
                    onClick={() => onPick(l)}
                    data-clarity-mask="true"
                    className={cn(
                      'truncate rounded-md px-1.5 py-0.5 text-start text-xs',
                      focusRingInset,
                      l.status === 'pending' ? 'bg-transparent text-[rgb(var(--text-secondary))] shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
                      selectedId === l.leaveId && 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
                    )}
                  >
                    {label(l)}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      </div>
      <p className="m-0 mt-2 px-1 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('leaveQueue.boardKey')}</p>
    </div>
  )
}
