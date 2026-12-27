/**
 * The planner's reads (plan §4.5): the school's years, the shown year's terms
 * (grading periods), one ADR-04 ledger read for the year's range, the year's
 * calendar dates (closure names and day marks), its holidays and breaks (its closing
 * calendar blocks, S5-02, #976 QA P1-4) and the school configuration (the
 * school week).
 */
import { useQuery } from '@tanstack/react-query'
import type { SchoolCalendarResponseDto } from '@aibrains/shared-types'
import { rangeKey } from '@edforge/date-utils'
import { apiGet } from '@/lib/api'
import { tenantService } from '@/services/tenant.service'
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
import { eventsOf, holidaysOf, termsWithCalendarExams, useYearHolidays } from './holidays'

const FIVE_MINUTES = 5 * 60 * 1000

const ledgerKey = (schoolId: string, yearId: string, range: { from: string; to: string } | null) =>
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
  schoolDaysChange?: { from: string; schoolDays: number[] }
  /** Present only on a server that takes a start date for a week change. */
  schoolDaysFromMaxDaysAhead?: number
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
  const blocks = useYearHolidays(schoolId, yearId)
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
    terms: termsWithCalendarExams(termsOf((Array.isArray(periods.data) ? periods.data : []) as PeriodLike[]), blocks.data ?? []),
    /** Whether the terms were read: an unread list is never shown as empty. */
    termsRead: periods.isSuccess,
    termsFailed: periods.isError,
    ledger: ledger.data as Ledger | undefined,
    ledgerFailed: ledger.isError,
    names: closureNames(dateRows),
    dates: dateRows,
    blocks: blocks.data ?? [],
    holidays: holidaysOf(blocks.data ?? []),
    events: eventsOf(blocks.data ?? []),
    /** Whether the holidays list was read: an unread list is never shown as empty. */
    holidaysRead: blocks.isSuccess,
    config: config.data as SchoolConfigLike | undefined,
    isLoading: yearsQuery.isLoading,
    error: yearsQuery.error,
    retry: () => {
      void yearsQuery.refetch()
      if (periods.isError) void periods.refetch()
    },
  }
}
