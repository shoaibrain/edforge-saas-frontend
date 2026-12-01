import type { CalendarDayMarks, CalendarEvent } from '@edforge/ui'
import { addIsoDays } from '@edforge/date-utils'

const MARK: Partial<Record<CalendarEvent['role'], keyof CalendarDayMarks>> = {
  closure: 'closed',
  exam: 'exam',
  staff: 'staff',
  event: 'event',
}

/** The month grid's marks by AD day: closed, exam band, staff dot, event dot. */
export function dayMarks(events: readonly CalendarEvent[]): Record<string, CalendarDayMarks> {
  const marks: Record<string, CalendarDayMarks> = {}
  for (const e of events) {
    const mark = MARK[e.role]
    if (!mark) continue
    const end = e.end && e.end > e.start ? e.end : e.start
    for (let d = e.start; d <= end; d = addIsoDays(d, 1)) marks[d] = { ...marks[d], [mark]: true }
  }
  return marks
}
