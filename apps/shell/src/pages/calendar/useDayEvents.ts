/**
 * What the school puts on a date at an hour (a club, a staff meeting), for
 * staff, on the views that draw one range: Day, Week and Month. The school's
 * year and the ledger do not carry these.
 */
import { useQuery } from '@tanstack/react-query'
import { getCalendarDates } from '../../services/calendar.service'
import type { LayeredEvent } from '../../lib/calendar/source'

const FIVE_MINUTES = 5 * 60 * 1000
const NONE: LayeredEvent[] = []
/** Exams and days off come from the school's year and the ledger. */
const TIMED = new Set(['school_program', 'conference_day', 'graduation', 'other'])

export function useDayEvents(schoolId: string | null, range: { start: string; end: string } | null, { leader }: { leader: boolean }) {
  const query = useQuery({
    queryKey: ['calendar', 'page-day-events', schoolId, range?.start, range?.end, leader],
    queryFn: async (): Promise<LayeredEvent[]> => {
      const { items } = await getCalendarDates(schoolId!, { startDate: range!.start, endDate: range!.end, limit: 100 })
      return items.flatMap(({ date, calendarEvents }) =>
        (calendarEvents ?? []).flatMap((event, i): LayeredEvent[] => {
          const { description, startTime, isAllDay, eventType, category } = event
          // The office's own business is not the whole staff's.
          if (isAllDay || !startTime || !description || !TIMED.has(eventType) || (category === 'administrative' && !leader)) return []
          const meeting = eventType === 'conference_day' || category === 'professional_development'
          const day = date.slice(0, 10)
          return [{ id: `day-event:${day}:${i}`, title: description, start: day, time: startTime.slice(0, 5), layer: meeting ? 'staff' : 'events', role: meeting ? 'staff' : 'event' }]
        }),
      )
    },
    enabled: !!schoolId && !!range,
    staleTime: FIVE_MINUTES,
    refetchOnWindowFocus: false,
  })
  return { events: query.data ?? NONE, isLoading: !!range && query.isLoading, isError: query.isError, retry: () => void query.refetch() }
}
