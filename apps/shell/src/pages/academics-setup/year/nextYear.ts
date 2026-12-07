/**
 * Starting the next year (S5-08, P-8 "New year"): the year after the latest
 * one is made by the server's rollover, POST …/academic-years/:yid/rollover,
 * first as a dry run that previews the year (dates, terms carried over, the
 * school week and the bell schedules), then for real. A BS year runs from
 * 1 Baishakh to the last day of Chaitra: 2084 from 2027-04-14 to 2028-04-12.
 * Nepal's public holidays for the new year can be added straight after.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { bsToGregorian, getBsMonthDays, gregorianToBs } from '@aibrains/shared-types'
import type { RolloverAcademicYearDto, RolloverAcademicYearResponseDto } from '@aibrains/shared-types'
import { tenantService } from '@/services/tenant.service'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import type { PlanCalendar, PlanYear } from './plan'
import { addHolidays, type HolidayBody } from './holidays'
import { yearsKey } from './status'

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

/** The BS year a day falls in: 2027-04-13 is 30 Chaitra 2083, 2027-04-14 is 1 Baishakh 2084. */
export function bsYearOn(iso: string): number | null {
  try {
    return gregorianToBs(iso.slice(0, 10)).year
  } catch {
    return null
  }
}

/** A BS year's first and last day in AD. */
export function bsYearDates(year: number): { start: string; end: string } {
  return { start: bsToGregorian(year, 1, 1), end: bsToGregorian(year, 12, getBsMonthDays(year, 12)) }
}

export interface NextYear {
  /** The year rolled over from: the shown one, which is the latest. */
  source: PlanYear
  /** 2084 for a BS school; null for a Gregorian one, whose name the server derives. */
  bsYear: number | null
}

/** The year after the shown one, while no later year exists; null otherwise. */
export function nextYearAfter(years: readonly PlanYear[], shown: PlanYear, calendar: PlanCalendar): NextYear | null {
  const start = shown.startDate.slice(0, 10)
  if (years.some((y) => y.id !== shown.id && y.startDate.slice(0, 10) > start)) return null
  if (calendar !== 'bikram_sambat') return { source: shown, bsYear: null }
  const last = bsYearOn(shown.endDate)
  return last ? { source: shown, bsYear: last + 1 } : null
}

/**
 * The year being set up after the shown one: the first later year still in
 * planning. While it exists "Start next year" is hidden (nextYearAfter), so
 * the planner shows it instead, to open it (#976 QA item 10).
 */
export function laterPlanningYear(years: readonly PlanYear[], shown: PlanYear): PlanYear | null {
  const start = shown.startDate.slice(0, 10)
  return (
    [...years]
      .filter((y) => y.id !== shown.id && y.status === 'planning' && y.startDate.slice(0, 10) > start)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ?? null
  )
}

/** The rollover body: the preview sends dryRun, the create is the same call without it. */
export function rolloverBody(next: Pick<NextYear, 'bsYear'>, dryRun: boolean): RolloverAcademicYearDto {
  const named = next.bsYear ? { name: String(next.bsYear), shortName: String(next.bsYear) } : {}
  return {
    ...(dryRun ? { dryRun: true } : {}),
    ...named,
    calendarSystem: next.bsYear ? 'bikram_sambat' : 'gregorian',
    copyBellSchedules: true,
  }
}

/** The preview's school week as day numbers (Sunday = 0). */
export function weekDays(days: readonly string[]): number[] {
  return days.map((d) => WEEKDAYS.indexOf(d as (typeof WEEKDAYS)[number])).filter((d) => d >= 0).sort((a, b) => a - b)
}

/** The seed holidays that fall inside the new year's dates. */
export function holidaysWithin(bodies: readonly HolidayBody[], start: string, end: string): HolidayBody[] {
  return bodies.filter((h) => h.date >= start.slice(0, 10) && (h.endDate ?? h.date) <= end.slice(0, 10))
}

export function useRolloverPreview(schoolId: string, next: NextYear) {
  return useQuery({
    queryKey: ['rollover-preview', schoolId, next.source.id, next.bsYear ?? 0],
    queryFn: () => tenantService.rolloverAcademicYear(schoolId, next.source.id, rolloverBody(next, true), REFUSAL_SHOWN),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
}

export interface StartedYear {
  result: RolloverAcademicYearResponseDto
  /** Holidays that couldn't be added to the new year. */
  failed: { body: HolidayBody; error: unknown }[]
}

export function useStartYear(schoolId: string, next: NextYear) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ holidays }: { holidays: HolidayBody[] }): Promise<StartedYear> => {
      const result = await tenantService.rolloverAcademicYear(schoolId, next.source.id, rolloverBody(next, false), REFUSAL_SHOWN)
      const yearId = result.targetYear.yearId
      const within = holidaysWithin(holidays, result.targetYear.startDate, result.targetYear.endDate)
      const failed = yearId && within.length ? await addHolidays(schoolId, yearId, within) : []
      return { result, failed }
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: yearsKey(schoolId) }),
  })
}
