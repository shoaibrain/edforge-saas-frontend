import { useQuery } from '@tanstack/react-query'
import { SCHOOL_READ_STALE_MS, schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { apiGet } from '../lib/api'
import { DAY_IDS, type DayId } from '../lib/classroom-rules'

/** What the academics service assumes when a school has no configuration (sections.service). */
const SERVER_DEFAULT_DAYS = [1, 2, 3, 4, 5]

export interface SchoolHours {
  startTime: string
  endTime: string
}

interface SchoolConfiguration {
  schoolDays?: number[]
  startTime?: string
  endTime?: string
}

/**
 * The school's working days in week order, read from its configuration
 * (`GET /schools/:schoolId/configuration`, `schoolDays`: 0 = Sunday … 6 =
 * Saturday). A PABSON school reads Sunday to Friday. Falls back to the
 * server's own default so the timetable matches the server's school-hours
 * check. `hours` are the configuration's start and end times, which that
 * check holds every class period to; null when the school has none.
 * `enabled: false` reads nothing (`isLoading` stays false).
 */
export function useSchoolDays(schoolId: string, enabled = true): { days: DayId[]; hours: SchoolHours | null; isLoading: boolean } {
  const query = useQuery<SchoolConfiguration, Error>({
    // The shell's own entry for the school's configuration: no second read (S4-01).
    queryKey: schoolConfigurationKey(schoolId),
    queryFn: () => apiGet<SchoolConfiguration>(`/schools/${schoolId}/configuration`),
    enabled: enabled && !!schoolId,
    staleTime: SCHOOL_READ_STALE_MS,
    refetchOnWindowFocus: false,
  })
  const stored = query.data?.schoolDays?.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  const numbers = stored && stored.length > 0 ? [...new Set(stored)].sort((a, b) => a - b) : SERVER_DEFAULT_DAYS
  const { startTime, endTime } = query.data ?? {}
  const hours = startTime && endTime ? { startTime, endTime } : null
  return { days: numbers.map((d) => DAY_IDS[d]), hours, isLoading: query.isLoading }
}

/**
 * The weekdays (0 = Sunday) the school does not meet, for days its calendar has
 * no row for: the school's own week, never one guessed from its calendar system.
 */
export function useWeekend(schoolId: string, enabled = true): { weekend: number[]; isLoading: boolean } {
  const { days, isLoading } = useSchoolDays(schoolId, enabled)
  const weekend = DAY_IDS.flatMap((id, i) => (days.includes(id) ? [] : [i]))
  return { weekend, isLoading }
}
