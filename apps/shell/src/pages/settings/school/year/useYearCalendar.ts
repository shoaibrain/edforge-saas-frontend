/**
 * Terms and holiday/event marks for the year the page shows. The shown year
 * (the open one) comes from `useSchoolYearData`; a year picked in the
 * switcher that isn't the shown one reads the same queries (same cache keys)
 * and is reshaped with the same helpers.
 */
import { useQuery } from '@tanstack/react-query'
import { tenantService } from '@/services/tenant.service'
import { getCalendarDates } from '@/services/calendar.service'
import { calendarKeys } from '@/hooks/useCalendar'
import { marksFromDates, termsFromPeriods, useSchoolYearData, type CalendarDateLike, type PeriodLike } from '@/lib/settings/school-year'
import type { CalendarMark, CalendarSystem, CalendarTerm } from '@/components/calendar'

export function useYearCalendar(
  schoolId: string,
  yearId: string,
  calendar: CalendarSystem,
  unnamed: { holiday: string; event: string },
): { terms: CalendarTerm[]; marks: CalendarMark[] } {
  const shown = useSchoolYearData(schoolId, calendar, unnamed)
  const other = !!yearId && yearId !== shown.yearId
  const periods = useQuery({
    queryKey: ['grading-periods', schoolId, yearId],
    queryFn: () => tenantService.getGradingPeriods(schoolId, yearId),
    enabled: other,
    staleTime: 5 * 60 * 1000,
  })
  const dates = useQuery({
    queryKey: [...calendarKeys.dates(schoolId), 'year-marks', yearId],
    queryFn: () => getCalendarDates(schoolId, { academicYearId: yearId, limit: 400 }),
    enabled: other,
    staleTime: 5 * 60 * 1000,
  })
  if (!other) return { terms: shown.terms, marks: shown.marks }
  const items = ((dates.data as { items?: CalendarDateLike[] } | undefined)?.items ?? []) as CalendarDateLike[]
  return {
    terms: termsFromPeriods((Array.isArray(periods.data) ? periods.data : []) as PeriodLike[]),
    marks: marksFromDates(items, unnamed),
  }
}
