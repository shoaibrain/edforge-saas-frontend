/**
 * Month, read only (#717 CA-02, board N1). Desktop and iPad: `MonthView`
 * with bands, chips and closed days. Phone: the full-size `CalendarMonth`
 * with marks, which fits 360 px without scrolling sideways, then the chosen
 * day's items as a list.
 */
import { CalendarMonth, GroupedList, ListRow, MonthView, type CalendarEvent } from '@edforge/ui'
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
}

const covers = (e: CalendarEvent, day: string) => e.start <= day && (e.end && e.end > e.start ? e.end : e.start) >= day

export default function MonthPane({ month, data, today, selected, daysOff, phone, loading, onSelectDay, onSelectEvent, onMonthChange }: MonthPaneProps) {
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

  return (
    <div className="flex flex-col gap-4">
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
