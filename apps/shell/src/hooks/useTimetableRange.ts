import { useInfiniteQuery } from '@tanstack/react-query'
import { useAcadFlag } from '@edforge/abac'
import { getTimetableRange, type TimetableRange } from '../services/timetable.service'

/** The days of a range for the caller, a class set or the whole school (edforge#1770). Off without acadSectionsSetup. */
export function useTimetableRange(schoolId: string, range: { from: string; to: string; scope: TimetableRange['scope']; academicYearId?: string }, enabled = true) {
  const on = useAcadFlag('acadSectionsSetup')
  const query = useInfiniteQuery<TimetableRange, Error>({
    queryKey: ['timetable', 'range', schoolId, range] as const,
    queryFn: ({ pageParam }) => getTimetableRange(schoolId, range, pageParam as string | undefined),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: on && enabled && !!schoolId && !!range.from && !!range.to,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const pages = query.data?.pages ?? []
  return { ...query, items: pages.flatMap((p) => p.items ?? []), nonSchoolDates: pages.flatMap((p) => p.nonSchoolDates ?? []) }
}
