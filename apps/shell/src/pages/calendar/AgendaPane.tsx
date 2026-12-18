/**
 * Day, agenda style (#717 CA-03; plan §0.8, §4.2). Reads the one or two BS
 * months around the day, the same reads Month makes, so they share the cache,
 * and adds the year's ledger for "School day 170 of 274".
 */
import { useMemo, type ReactNode } from 'react'
import { DayView, type CalendarEvent } from '@edforge/ui'
import type { DayStatus, LayeredEvent } from '../../lib/calendar/source'
import type { MonthData } from '../../lib/calendar/useCalendarRanges'
import { usePageText } from './text'
import { countSchoolDays, dayStatus } from './status'

export interface AgendaPaneProps {
  /** The chosen AD day. */
  day: string
  months: readonly MonthData[]
  /** The year's days ledger, for the school-day count. */
  yearDays?: Readonly<Record<string, DayStatus>>
  today: string
  onSelectEvent: (event: CalendarEvent) => void
  /** The caller's classes that day (#1245). */
  classes?: ReactNode
}

export default function AgendaPane({ day, months, yearDays, today, onSelectEvent, classes }: AgendaPaneProps) {
  const text = usePageText()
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
  const year = useMemo(() => countSchoolDays(yearDays), [yearDays])
  const known = Object.keys(days).length > 0 ? days : undefined

  return (
    <>
      <DayView
        day={day}
        today={today}
        events={events}
        status={dayStatus(day, known, events, text, year)}
        onSelectEvent={onSelectEvent}
        className="px-5 py-2 phone:px-0"
      />
      {classes}
    </>
  )
}
