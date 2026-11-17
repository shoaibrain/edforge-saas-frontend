import { useQuery } from '@tanstack/react-query'
import { apiGet } from '../lib/api'

/** Day ids in JavaScript order (0 = Sunday), as the school configuration stores them. */
export const DAY_IDS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export type DayId = (typeof DAY_IDS)[number]

/** What the academics service assumes when a school has no configuration (sections.service). */
const SERVER_DEFAULT_DAYS = [1, 2, 3, 4, 5]

/**
 * The school's working days in week order, read from its configuration
 * (`GET /schools/:schoolId/configuration`, `schoolDays`: 0 = Sunday … 6 =
 * Saturday). A PABSON school reads Sunday to Friday. Falls back to the
 * server's own default so the timetable matches the server's school-hours
 * check.
 */
export function useSchoolDays(schoolId: string): { days: DayId[]; isLoading: boolean } {
  const query = useQuery<{ schoolDays?: number[] }, Error>({
    queryKey: ['schools', schoolId, 'configuration', 'schoolDays'],
    queryFn: () => apiGet<{ schoolDays?: number[] }>(`/schools/${schoolId}/configuration`),
    enabled: !!schoolId,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const stored = query.data?.schoolDays?.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  const numbers = stored && stored.length > 0 ? [...new Set(stored)].sort((a, b) => a - b) : SERVER_DEFAULT_DAYS
  return { days: numbers.map((d) => DAY_IDS[d]), isLoading: query.isLoading }
}
