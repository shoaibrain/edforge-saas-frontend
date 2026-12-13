/**
 * Month, read only (#717 CA-02, board N1). Desktop and iPad: `MonthView`
 * with bands, chips and closed days. Phone: the full-size `CalendarMonth`
 * with marks, which fits 360 px without scrolling sideways, then the chosen
 * day's items as a list. On a phone the month's title (with its AD span, and
 * its length when not 30 or 31 days, §10.2) opens the Year (plan §4.1), and
 * arrows beside it step one month back or forward.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { CalendarMonth, GroupedList, ListRow, MonthView, cn, focusRing, type CalendarEvent } from '@edforge/ui'
import { bsRange, getDaysInBSMonth } from '@edforge/date-utils'
import type { BsMonth, MonthData } from '../../lib/calendar/useCalendarRanges'
import { usePageText, weekdayOf } from './text'
import { dayMarks } from './marks'

export interface MonthPaneProps {
  month: BsMonth
  data?: MonthData
  today: string
  /** AD day. */
  selected: string
  daysOff: readonly number[]
  phone: boolean
  loading: boolean
  onSelectDay: (day: string) => void
  onSelectEvent: (event: CalendarEvent) => void
  onMonthChange: (next: BsMonth) => void
  /** Phone: the month title opens the Year. */
  onOpenYear?: () => void
}

/** The BS month `by` months away. */
const shiftMonth = ({ year, month }: BsMonth, by: number): BsMonth => {
  const index = year * 12 + (month - 1) + by
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

const monthStep = cn('flex h-11 w-11 items-center justify-center rounded-full text-[rgb(var(--tint))] hover:bg-[rgb(var(--background-tertiary))]', focusRing)

const covers = (e: CalendarEvent, day: string) => e.start <= day && (e.end && e.end > e.start ? e.end : e.start) >= day

export default function MonthPane({ month, data, today, selected, daysOff, phone, loading, onSelectDay, onSelectEvent, onMonthChange, onOpenYear }: MonthPaneProps) {
  const text = usePageText()
  const events = data?.events ?? []

  if (!phone) {
    return (
      <MonthView
        year={month.year}
        month={month.month}
        today={today}
        selected={selected}
        daysOff={daysOff}
        events={events}
        onSelectDay={onSelectDay}
        onSelectEvent={onSelectEvent}
        onMonthChange={onMonthChange}
        className={loading ? 'opacity-80' : undefined}
      />
    )
  }

  const onDay = events.filter((e) => covers(e, selected))
  const status = data?.days[selected]
  const empty =
    status && !status.instructional
      ? status.reason === 'weekend'
        ? text.t('month.dayOff')
        : status.reason === 'outside_year'
          ? text.t('day.outsideYear')
          : text.t('month.closed')
      : status?.instructional
        ? text.t('day.schoolDay')
        : daysOff.includes(weekdayOf(selected))
          ? text.t('month.dayOff')
          : text.t('day.nothing')

  const range = bsRange(month.year, month.month)
  const length = getDaysInBSMonth(month.year, month.month)
  const line = [
    range && text.adSpan(range.start, range.end),
    length !== 30 && length !== 31 && text.t('monthLength', { count: length, n: text.n(length) }),
    data?.schoolDays != null && text.t('schoolDays', { count: data.schoolDays, n: text.n(data.schoolDays) }),
  ]
    .filter(Boolean)
    .join(' · ')
  const title = text.monthYear(month.year, month.month)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="m-0 text-2xl font-bold text-[rgb(var(--text-primary))]">
            {onOpenYear ? (
              <button
                type="button"
                onClick={onOpenYear}
                aria-label={text.t('month.showYear', { month: title })}
                className="flex min-h-11 items-center gap-1 rounded-lg text-start"
              >
                {title}
                <ChevronRight aria-hidden="true" className="h-5 w-5 text-[rgb(var(--text-secondary))] rtl:rotate-180" />
              </button>
            ) : (
              title
            )}
          </h2>
          {line && <p className="m-0 text-base text-[rgb(var(--text-secondary))]">{line}</p>}
        </div>
        <div className="flex shrink-0 items-center">
          <button type="button" aria-label={text.t('previousMonth')} onClick={() => onMonthChange(shiftMonth(month, -1))} className={monthStep}>
            <ChevronLeft aria-hidden="true" className="h-5 w-5 rtl:rotate-180" />
          </button>
          <button type="button" aria-label={text.t('nextMonth')} onClick={() => onMonthChange(shiftMonth(month, 1))} className={monthStep}>
            <ChevronRight aria-hidden="true" className="h-5 w-5 rtl:rotate-180" />
          </button>
        </div>
      </div>
      <CalendarMonth
        year={month.year}
        month={month.month}
        today={today}
        selected={selected}
        daysOff={daysOff}
        marks={dayMarks(events)}
        onSelect={(day) => onSelectDay(day)}
        onMonthChange={onMonthChange}
      />
      <GroupedList header={`${text.weekday(selected, 'long')} ${text.bsDay(selected, false)}`} headingLevel={2}>
        {onDay.length > 0 ? (
          onDay.map((e) => (
            <ListRow
              key={e.id}
              title={e.title}
              subtitle={[text.t(`roles.${e.role}`), e.end && e.end !== e.start ? text.bsSpan(e.start, e.end) : null].filter(Boolean).join(' · ')}
              onPress={() => onSelectEvent(e)}
            />
          ))
        ) : (
          <ListRow title={loading ? text.t('loading') : empty} />
        )}
      </GroupedList>
    </div>
  )
}
