/**
 * Who is absent today, read only when asked (S4-03): the Attendance tab's
 * counts come from the one sections summary; "See who" reads the day's
 * register of just the classrooms the summary says have someone absent.
 */
import { useQueries } from '@tanstack/react-query'
import { getSectionAttendanceByDate, type SectionAttendanceRecord } from '../services/academics.service'
import { sectionAttendanceKeys } from './useSectionAttendance'

export interface DayAbsentees {
  records: SectionAttendanceRecord[]
  isLoading: boolean
  isError: boolean
  refetch: () => void
}

export function useDayAbsentees(schoolId: string, day: string, sectionIds: readonly string[], enabled: boolean): DayAbsentees {
  const reads = useQueries({
    queries: sectionIds.map((sectionId) => ({
      queryKey: sectionAttendanceKeys.records(sectionId, schoolId, day),
      queryFn: async () => (await getSectionAttendanceByDate(sectionId, schoolId, day)).items,
      enabled: enabled && !!schoolId,
      staleTime: 30 * 1000,
    })),
  })
  return {
    records: reads.flatMap((r) => (r.data ?? []).filter((x) => x.status === 'absent')),
    isLoading: enabled && reads.some((r) => r.isLoading),
    isError: reads.some((r) => r.isError),
    refetch: () => reads.filter((r) => r.isError).forEach((r) => void r.refetch()),
  }
}
