/**
 * usePortalCalendarDates — Shell-local hook for calendar dates
 *
 * Returns holiday and event data for heatmap overlay.
 * Follows the portal hook pattern from usePortalStudentGrades.ts.
 */

import { useQuery } from '@tanstack/react-query'
import { apiGet } from '../lib/api'

export const portalCalendarKeys = {
  all: ['portal-calendar-dates'] as const,
  list: (schoolId: string, yearId: string, from: string, to: string) => [...portalCalendarKeys.all, schoolId, yearId, from, to],
}

export interface CalendarDate {
  id: string
  date: string
  eventType: string
  name?: string
  description?: string
  isInstructionalDay: boolean
  isHoliday: boolean
}

export interface CalendarDateListResponse {
  items: CalendarDate[]
  total: number
}

export function usePortalCalendarDates(schoolId: string, yearId: string, range: { from: string; to: string }) {
  return useQuery({
    queryKey: portalCalendarKeys.list(schoolId, yearId, range.from, range.to),
    queryFn: () =>
      apiGet<CalendarDateListResponse>(`/schools/${schoolId}/calendar-dates`, {
        academicYearId: yearId,
        from: range.from,
        to: range.to,
      }),
    enabled: !!schoolId && !!yearId,
    staleTime: 5 * 60 * 1000,
  })
}
