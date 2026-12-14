import { useQuery } from '@tanstack/react-query'
import { apiGet } from '../lib/api'
import { usePortalRequest } from '../lib/portal-role'

export interface PortalTimetableItem {
  date: string
  order: number
  classPeriodId: string
  periodName: string | null
  startTime: string | null
  endTime: string | null
  sectionId: string
  sectionName: string
  courseName: string | null
  room: string | null
  studentId?: string
}

export interface PortalTimetable {
  items: PortalTimetableItem[]
  nonSchoolDates: string[]
}

export const portalTimetableKeys = {
  week: (schoolId: string, from: string, to: string, academicYearId?: string) =>
    ['portal-timetable', schoolId, from, to, academicYearId ?? ''] as const,
}

/** The linked students' dated classes for a week, read from `GET /academics/sections?view=timetable&from&to&scope=me`. */
export function usePortalTimetable(
  schoolId: string,
  from: string,
  to: string,
  { academicYearId, enabled }: { academicYearId?: string; enabled: boolean },
) {
  const request = usePortalRequest()
  return useQuery({
    queryKey: portalTimetableKeys.week(schoolId, from, to, academicYearId),
    queryFn: () =>
      apiGet<PortalTimetable>(
        '/academics/sections',
        { schoolId, view: 'timetable', scope: 'me', from, to, ...(academicYearId && { academicYearId }) },
        request,
      ),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

/** One student's rows; the read carries every linked child, so a parent narrows to the one shown. */
export function itemsForStudent(items: readonly PortalTimetableItem[], studentId?: string): PortalTimetableItem[] {
  if (!studentId || !items.some((i) => i.studentId)) return [...items]
  return items.filter((i) => i.studentId === studentId)
}
