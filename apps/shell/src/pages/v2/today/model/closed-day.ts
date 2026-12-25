/** The words of a day with no school: the calendar's own name for it, and when classes start again. */

interface CalendarDay {
  date: string
  isInstructionalDay: boolean
  isHoliday?: boolean
  calendarEvents?: ReadonlyArray<{ eventType: string; description?: string }>
}

const CLOSING = new Set(['holiday', 'break', 'non_instructional_day', 'student_holiday', 'teacher_only', 'in_service', 'weather_day'])

export function closedName(events: ReadonlyArray<{ eventType: string; description?: string }> | undefined): string | undefined {
  return events?.find((e) => CLOSING.has(e.eventType) && e.description)?.description
}

const spoken = (day: string) => new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))

export function closedDay(dates: readonly CalendarDay[], today: string): { name?: string; line: string } {
  const name = closedName(dates.find((d) => d.date.slice(0, 10) === today)?.calendarEvents)
  const next = dates
    .filter((d) => d.isInstructionalDay && !d.isHoliday)
    .map((d) => d.date.slice(0, 10))
    .filter((d) => d > today)
    .sort()[0]
  if (!next) return { name, line: 'There are no classes today.' }
  const tomorrow = Date.parse(`${next}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`) === 86_400_000
  return { name, line: `Classes start again ${tomorrow ? 'tomorrow,' : 'on'} ${spoken(next)}.` }
}
