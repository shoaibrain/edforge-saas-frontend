/**
 * Week and Day, agenda style (#717 CA-03; plan §0.8, §4.2). The week reads
 * the one or two BS months it touches, the same reads Month makes, so they
 * share the cache; Day adds the year's ledger for "School day 170 of 274".
 * 768–1023 and phones get the compact week (N12).
 */
import { useMemo } from 'react'
import { DayView, WeekView, type CalendarEvent } from '@edforge/ui'
import type { DayStatus, LayeredEvent } from '../../lib/calendar/source'
import type { MonthData } from '../../lib/calendar/useCalendarRanges'
import { usePageText } from './text'
import { countSchoolDays, dayStatus } from './status'
import { DayClasses, useDayClasses } from './DayClasses'

export interface AgendaPaneProps {
  mode: 'week' | 'day'
  /** The chosen AD day. */
  day: string
  /** The week's seven AD days. */
  week: readonly string[]
  months: readonly MonthData[]
  /** The year's days ledger, for the school-day count; Day only. */
  yearDays?: Readonly<Record<string, DayStatus>>
  today: string
  daysOff: readonly number[]
  compact: boolean
  onSelectDay: (day: string) => void
  onSelectEvent: (event: CalendarEvent) => void
  /** Day only: the school whose classes of the caller's are listed that day (#1245). */
  classesAt?: string
}

export default function AgendaPane({ mode, day, week, months, yearDays, today, daysOff, compact, onSelectDay, onSelectEvent, classesAt }: AgendaPaneProps) {
  const text = usePageText()
  const own = useDayClasses(mode === 'day' ? (classesAt ?? '') : '', day)
  const { events, days } = useMemo(() => {
    const seen = new Set<string>()
    const events: LayeredEvent[] = []
    const days: Record<string, DayStatus> = {}
    for (const m of months) {
      Object.assign(days, m.days)
      for (const e of m.events) {
        if (seen.has(e.id)) continue
        seen.add(e.id)
        events.push(e)
      }
    }
    return { events, days }
  }, [months])
  const year = useMemo(() => (mode === 'day' ? countSchoolDays(yearDays) : undefined), [mode, yearDays])
  const known = Object.keys(days).length > 0 ? days : undefined

  if (mode === 'day') {
    return (
      <>
        <DayView
          day={day}
          today={today}
          events={events}
          status={dayStatus(day, known, events, text, year)}
          onSelectEvent={onSelectEvent}
          className="px-5 py-2 phone:px-0"
          emptyLine={own.none}
        />
        {classesAt && <DayClasses schoolId={classesAt} day={day} own={own} />}
      </>
    )
  }

  const statuses: Record<string, string> = {}
  for (const d of week) {
    const s = dayStatus(d, known, events, text)
    if (s) statuses[d] = s
  }
  return (
    <WeekView
      days={week}
      today={today}
      selected={day}
      daysOff={daysOff}
      events={events}
      statuses={statuses}
      compact={compact}
      label={text.weekTitle(week[0], week[6])}
      onSelectDay={onSelectDay}
      onSelectEvent={onSelectEvent}
      className={compact ? 'px-5 pb-6 phone:px-0' : undefined}
    />
  )
}
