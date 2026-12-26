/**
 * What the school puts on a date at an hour (a club, a staff meeting), for the
 * views that draw one range: Day, Week and Month. The school's year and the
 * ledger do not carry these.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { usePersonas } from '@edforge/abac'
import { isFeatureOn } from '@edforge/api-client/features'
import { dayEventItems } from '../../components/calendar/data/day-events'
import { eventsOf } from '../../components/calendar/data/feeds'
import { ownGrades } from '../../components/calendar/data/own-grades'
import { isFamily } from '../../components/calendar/data/who-sees'
import type { LayeredEvent } from '../../lib/calendar/source'
import type { LayerId } from '../../lib/calendar/search'
import { usersService, type UserResponseDto } from '../../services/users.service'
import { useAuthStore } from '../../stores/auth.store'

const FIVE_MINUTES = 5 * 60 * 1000
const NONE: LayeredEvent[] = []

const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`

const PLACE: Record<string, { layer: LayerId; role: LayeredEvent['role'] }> = {
  meeting: { layer: 'staff', role: 'staff' },
  exam: { layer: 'terms', role: 'exam' },
}

export function useDayEvents(schoolId: string | null, range: { start: string; end: string } | null) {
  const client = useQueryClient()
  const personas = usePersonas()
  const userId = useAuthStore((s) => s.user?.id)
  const query = useQuery({
    queryKey: ['calendar', 'page-day-events', schoolId, range?.start, range?.end, personas, userId],
    queryFn: async ({ signal }): Promise<LayeredEvent[]> => {
      const read = { family: isFamily(personas), detailed: await isFeatureOn(client, 'acadCalendarEventDetail') }
      const [events, grades, profile] = await Promise.all([
        eventsOf(schoolId!, { from: range!.start, to: range!.end }, read, signal),
        ownGrades(client, schoolId!, personas),
        // The account page's entry, asked for only when a view draws events.
        userId ? client.ensureQueryData<UserResponseDto>({ queryKey: ['user', userId], queryFn: () => usersService.getUser(userId) }) : null,
      ])
      const staffId = profile?.staffId
      return dayEventItems(events, { personas, staffId, grades }).map((item) => ({
        id: item.id,
        title: item.title,
        start: item.start,
        ...(item.startMinute !== undefined && { time: clock(item.startMinute) }),
        ...(PLACE[item.kind] ?? { layer: 'events', role: 'event' }),
      }))
    },
    enabled: !!schoolId && !!range && personas.length > 0,
    staleTime: FIVE_MINUTES,
    refetchOnWindowFocus: false,
  })
  return { events: query.data ?? NONE, isLoading: !!range && query.isLoading, isError: query.isError, retry: () => void query.refetch() }
}
