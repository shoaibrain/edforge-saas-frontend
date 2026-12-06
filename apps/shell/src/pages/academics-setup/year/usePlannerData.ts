/**
 * The planner's reads (plan §4.5): the school's years, the shown year's terms
 * (grading periods), one ADR-04 ledger read for the year's range, the year's
 * calendar dates (closure names only), its holidays (the list an edit
 * deletes from, S5-02) and the school configuration (the school week).
 * Years, terms, holidays, dates and configuration share the old planner's
 * cache keys, so moving between the two reads nothing twice.
 */
import { useQuery } from '@tanstack/react-query'
import type { SchoolCalendarResponseDto } from '@aibrains/shared-types'
import { rangeKey } from '@edforge/date-utils'
import { apiGet } from '@/lib/api'
import { tenantService, type Holiday } from '@/services/tenant.service'
import { getCalendarDates } from '@/services/calendar.service'
import { calendarKeys } from '@/hooks/useCalendar'
import {
  closureNames,
  defaultYear,
  ledgerRange,
  planMonths,
  termsOf,
  type CalendarDateLike,
  type Ledger,
  type PeriodLike,
  type PlanCalendar,
  type PlanYear,
} from './plan'
import { SCHOOL_READ_STALE_MS, schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { holidaysKey } from './holidays'

const FIVE_MINUTES = 5 * 60 * 1000

export const ledgerKey = (schoolId: string, yearId: string, range: { from: string; to: string } | null) =>
  ['school-calendar-ledger', range ? rangeKey(schoolId, { start: range.from, end: range.to }, yearId) : `${schoolId}|${yearId}`] as const

function getLedger(schoolId: string, academicYearId: string, from: string, to: string): Promise<SchoolCalendarResponseDto> {
  return apiGet<SchoolCalendarResponseDto>('/academics/attendance/school-calendar', { schoolId, academicYearId, from, to })
}

interface YearRecord {
  id?: string
  yearId?: string
  name?: string
  status?: string
  isCurrent?: boolean
  startDate?: string
  endDate?: string
}

export interface SchoolConfigLike {
  schoolDays?: number[]
}

export function usePlannerData(schoolId: string, calendar: PlanCalendar, requestedYearId: string | undefined) {
  const yearsQuery = useQuery({
    queryKey: ['academicYears', schoolId],
    queryFn: () => tenantService.getAcademicYears(schoolId),
    staleTime: FIVE_MINUTES,
  })
  const years: PlanYear[] = ((Array.isArray(yearsQuery.data) ? yearsQuery.data : []) as YearRecord[])
    .map((y) => ({ id: y.yearId || y.id || '', name: y.name, status: y.status, isCurrent: y.isCurrent, startDate: y.startDate ?? '', endDate: y.endDate ?? '' }))
    .filter((y) => y.id && y.startDate && y.endDate)
  const year = years.find((y) => y.id === requestedYearId) ?? defaultYear(years)
  const yearId = year?.id ?? ''
  const months = year ? planMonths(calendar, year) : []
  const range = ledgerRange(months)

  const periods = useQuery({
    queryKey: ['grading-periods', schoolId, yearId],
    queryFn: () => tenantService.getGradingPeriods(schoolId, yearId),
    enabled: !!yearId,
    staleTime: FIVE_MINUTES,
  })
  const ledger = useQuery({
    queryKey: ledgerKey(schoolId, yearId, range),
    queryFn: () => getLedger(schoolId, yearId, range!.from, range!.to),
    enabled: !!yearId && !!range,
    staleTime: FIVE_MINUTES,
  })
  const dates = useQuery({
    queryKey: [...calendarKeys.dates(schoolId), 'year-marks', yearId],
    queryFn: () => getCalendarDates(schoolId, { academicYearId: yearId, limit: 400 }),
    enabled: !!yearId,
    staleTime: FIVE_MINUTES,
  })
  const holidays = useQuery({
    queryKey: holidaysKey(schoolId, yearId),
    queryFn: () => tenantService.getHolidays(schoolId, yearId),
    enabled: !!yearId,
    staleTime: FIVE_MINUTES,
  })
  const config = useQuery({
    queryKey: schoolConfigurationKey(schoolId),
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    staleTime: SCHOOL_READ_STALE_MS,
  })

  const dateRows = ((dates.data as { items?: CalendarDateLike[] } | undefined)?.items ?? []) as CalendarDateLike[]
  return {
    years,
    year,
    months,
    terms: termsOf((Array.isArray(periods.data) ? periods.data : []) as PeriodLike[]),
    ledger: ledger.data as Ledger | undefined,
    ledgerFailed: ledger.isError,
    names: closureNames(dateRows),
    holidays: [...((Array.isArray(holidays.data) ? holidays.data : []) as Holiday[])].sort((a, b) => a.date.localeCompare(b.date)),
    config: config.data as SchoolConfigLike | undefined,
    isLoading: yearsQuery.isLoading,
    error: yearsQuery.error,
    retry: () => void yearsQuery.refetch(),
  }
}
