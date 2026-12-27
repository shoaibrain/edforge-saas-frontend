import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SCHOOL_READ_STALE_MS, currentAcademicYearKey } from '@edforge/api-client/school-reads'
import { schoolToday } from '@edforge/date-utils'
import { useSettings } from '@/lib/shell-context'
import { useShiftsByGrade } from '@/lib/scheduling/shifts'
import { useLocations } from '@/hooks/useLocations'
import { getCurrentAcademicYear } from '@/services/home.service'
import { getCourseGrades, type CourseGrades } from '@/lib/school/course-grades'
import { getYearSections, type RoomSectionDto } from '@/services/section-rooms.service'
import { buildRoomRows, unplacedClasses } from './rooms'

const roomsKeys = {
  sections: (schoolId: string, yearId: string) => ['academics-setup', 'rooms', 'sections', schoolId, yearId] as const,
  courses: (schoolId: string) => ['academics-setup', 'rooms', 'courses', schoolId] as const,
}

export function useRoomsData(schoolId: string) {
  const today = schoolToday(useSettings().timezone)
  const year = useQuery({
    queryKey: currentAcademicYearKey(schoolId),
    queryFn: () => getCurrentAcademicYear(schoolId),
    staleTime: SCHOOL_READ_STALE_MS,
    refetchOnWindowFocus: false,
  })
  const yearId = year.data?.yearId ?? null
  const locations = useLocations(schoolId)
  const sections = useQuery<RoomSectionDto[], Error>({
    queryKey: roomsKeys.sections(schoolId, yearId ?? ''),
    queryFn: () => getYearSections(schoolId, yearId!),
    enabled: !!yearId,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const courses = useQuery<CourseGrades[], Error>({
    queryKey: roomsKeys.courses(schoolId),
    queryFn: () => getCourseGrades(schoolId),
    enabled: !!yearId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const shifts = useShiftsByGrade(schoolId)

  const rooms = useMemo(() => locations.data?.items ?? [], [locations.data])
  const allSections = useMemo(() => sections.data ?? [], [sections.data])
  const rows = useMemo(() => buildRoomRows(rooms, allSections, courses.data ?? [], shifts.data), [rooms, allSections, courses.data, shifts.data])
  const unplaced = useMemo(() => unplacedClasses(allSections, rooms), [allSections, rooms])

  const reads = [year, locations, ...(yearId ? [sections, courses] : [])]
  // A first read that waits for a connection has no data and no error: its classes are not "none",
  // and a room must not be deleted as if it held none.
  const unread = reads.some((r) => r.data === undefined && r.fetchStatus === 'paused')
  return {
    isLoading: reads.some((r) => r.isLoading) || shifts.isLoading,
    isError: unread || reads.some((r) => r.isError) || shifts.isError,
    retry: () => reads.filter((r) => r.data === undefined || r.isError).forEach((r) => void r.refetch()),
    today,
    year: year.data ?? null,
    rooms,
    rows,
    unplaced,
    shifts: shifts.data.shifts,
  }
}

export type RoomsData = ReturnType<typeof useRoomsData>
