import { useInfiniteQuery, type QueryClient } from '@tanstack/react-query'
import type { SectionTimetableResponseDto, TeacherLoadDto } from '@edforge/types/scheduling'
import { getSchoolTimetablePage } from '../services/timetable.service'

export const timetableKeys = {
  all: ['timetable'] as const,
  school: (schoolId: string) => [...timetableKeys.all, schoolId] as const,
  schoolDay: (schoolId: string, date: string) => [...timetableKeys.school(schoolId), date, 'school'] as const,
}

export function useSchoolTimetable(schoolId: string, date: string, enabled = true) {
  const query = useInfiniteQuery<SectionTimetableResponseDto, Error>({
    queryKey: timetableKeys.schoolDay(schoolId, date),
    queryFn: ({ pageParam }) => getSchoolTimetablePage(schoolId, date, pageParam as string | undefined),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: enabled && !!schoolId && !!date,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const pages = query.data?.pages ?? []
  return {
    ...query,
    periods: pages.flatMap((page) => page.periods),
    // The server counts the load over the whole day on every page; the first page's is the one to show.
    teacherLoad: pages[0]?.teacherLoad ?? ([] as TeacherLoadDto[]),
  }
}

/** After an edit the timetable starts again from page 1: offsets shift, so pages are never patched. */
export function resetSchoolTimetable(queryClient: QueryClient, schoolId?: string) {
  return queryClient.resetQueries({ queryKey: schoolId ? timetableKeys.school(schoolId) : timetableKeys.all })
}
