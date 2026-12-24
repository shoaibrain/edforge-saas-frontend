/**
 * Month, read only (#717 CA-02, board N1). Desktop and iPad: `MonthView`
 * with bands, chips and closed days. Phone: the full-size `CalendarMonth`
 * with marks, which fits 360 px without scrolling sideways, then the chosen
 * day's items as a list. On a phone the month's title (with its AD span, and
 * its length when not 30 or 31 days, §10.2) opens the Year (plan §4.1), and
 * arrows beside it step one month back or forward.
 */
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from 'lucide-react'
import { CalendarGrid, GroupedList, ListRow, MonthView, cn, focusRing, type CalendarEvent } from '@edforge/ui'
import { bsMonthName, bsMonthMatrix, bsRange, getDaysInBSMonth } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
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
  const { i18n } = useTranslation('calendar')
  const events = useMemo(() => data?.events ?? [], [data?.events])
  const [folded, setFolded] = useState(false)
  const matrix = useMemo(() => bsMonthMatrix(month.year, month.month, 0), [month.year, month.month])
  const gridDays = useMemo(() => {
    if (!folded) return matrix.flat()
    return matrix.find((row) => row.some((c) => c.ad === selected)) ?? matrix[0] ?? []
  }, [matrix, folded, selected])
  const marks = useMemo(() => dayMarks(events), [events])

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
  const upcoming = events.filter((e) => e.start > selected).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 5)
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
          <h2 className="m-0 text-phone-body font-semibold text-[rgb(var(--text-primary))]">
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
      <CalendarGrid
        days={gridDays}
        density={folded ? 'week' : 'month'}
        adBeneath
        label={title}
        today={today}
        daysOff={daysOff}
        edgeLabel={(c) => (!c.inMonth && c.bs.day === 1 ? bsMonthName(c.bs.month, i18n.language) : undefined)}
        selection="single"
        value={selected}
        onChange={(day) => typeof day === 'string' && onSelectDay(day)}
        marks={(c) => [marks[c.ad]?.exam && 'exam', marks[c.ad]?.event && 'event'].filter((m): m is 'exam' | 'event' => !!m)}
        closed={(c) => !!marks[c.ad]?.closed || (data?.days[c.ad] ? !data.days[c.ad].instructional && data.days[c.ad].reason !== 'weekend' : false)}
      />
      <button
        type="button"
        onClick={() => setFolded((f) => !f)}
        className={cn('flex min-h-11 items-center justify-center gap-1 self-center rounded-full px-4 text-phone-subhead font-semibold text-[rgb(var(--tint))]', focusRing)}
      >
        {folded ? <ChevronDown aria-hidden="true" className="h-4 w-4" /> : <ChevronUp aria-hidden="true" className="h-4 w-4" />}
        {folded ? text.t('month.showMonth') : text.t('month.showWeek')}
      </button>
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
      {upcoming.length > 0 && (
        <GroupedList header={text.t('month.comingUp')} headingLevel={2}>
          {upcoming.map((e) => (
            <ListRow key={e.id} title={e.title} subtitle={text.bsSpan(e.start, e.end)} onPress={() => onSelectEvent(e)} />
          ))}
        </GroupedList>
      )}
    </div>
  )
}
