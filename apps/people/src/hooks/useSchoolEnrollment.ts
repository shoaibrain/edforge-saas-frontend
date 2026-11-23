/**
 * Students enrolled at a school in its current academic year, from
 * `GET /academics/dashboard/overview`: the figure Home and the Academics
 * overview show.
 */

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiGet } from '../lib/api'
import { useCurrentAcademicYear } from './useAcademicYear'

interface DashboardOverview {
  enrollment: { totalEnrolled: number } | null
}

function todayISO(): string {
  const now = new Date()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${m}-${d}`
}

export function useSchoolEnrolledTotal(schoolId: string | undefined) {
  const { data: year } = useCurrentAcademicYear(schoolId)
  const date = useMemo(todayISO, [])
  return useQuery({
    queryKey: ['people', 'school-enrolled', schoolId, year?.yearId, date],
    queryFn: () =>
      apiGet<DashboardOverview>('/academics/dashboard/overview', {
        schoolId,
        academicYearId: year!.yearId,
        date,
      }),
    enabled: !!schoolId && !!year?.yearId,
    select: (overview) => overview.enrollment?.totalEnrolled,
    staleTime: 60_000,
    retry: false,
  })
}
