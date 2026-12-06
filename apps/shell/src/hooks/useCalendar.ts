/**
 * useCalendar Hooks
 *
 * React Query hooks for Calendar domain data fetching and mutations.
 * Follows the query key factory pattern from useEducationOrgs.ts.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { extractApiErrorMessage } from '@edforge/api-client'
import type {
  CalendarDateResponseDto,
  CalendarDateListResponseDto,
  UpdateCalendarDateDto,
  CalendarSummaryDto,
  AcademicSessionResponseDto,
  AcademicSessionListResponseDto,
  CreateAcademicSessionDto,
  UpdateAcademicSessionDto,
} from '@aibrains/shared-types'
import {
  getCalendarDates,
  updateCalendarDate,
  getCalendarStats,
  generateCalendar,
  getLocaleHolidays,
  getAcademicSessions,
  createAcademicSession,
  updateAcademicSession,
  deleteAcademicSession,
} from '../services/calendar.service'
import type { GenerateCalendarBody, GenerateCalendarResult, LocaleHolidayResponse } from '../services/calendar.service'
import { createHoliday, deleteHoliday, getHolidays, getHolidaySeeds, updateGradingPeriod, type CreateHolidayDto } from '../services/tenant.service'
import { REFUSAL_SHOWN } from './useWriteErrorToast'

// ============================================================================
// QUERY KEY FACTORY
// ============================================================================

export const calendarKeys = {
  all: ['calendar'] as const,
  calendars: (schoolId: string) => [...calendarKeys.all, 'calendars', schoolId] as const,
  dates: (schoolId: string) => [...calendarKeys.all, 'dates', schoolId] as const,
  dateList: (schoolId: string, params?: Record<string, unknown>) => [...calendarKeys.dates(schoolId), 'list', params] as const,
  date: (schoolId: string, date: string) => [...calendarKeys.dates(schoolId), date] as const,
  stats: (schoolId: string, yearId: string) => [...calendarKeys.all, 'stats', schoolId, yearId] as const,
  sessions: (schoolId: string) => [...calendarKeys.all, 'sessions', schoolId] as const,
  sessionList: (schoolId: string, yearId?: string) => [...calendarKeys.sessions(schoolId), 'list', yearId] as const,
}

// ============================================================================
// CALENDAR DATE QUERY HOOKS
// ============================================================================

export function useCalendarDates(
  schoolId: string,
  params: {
    academicYearId: string
    startDate?: string
    endDate?: string
    eventType?: string
    isInstructionalDay?: boolean
    limit?: number
  },
  enabled = true
) {
  return useQuery<CalendarDateListResponseDto, Error>({
    queryKey: calendarKeys.dateList(schoolId, params as Record<string, unknown>),
    queryFn: () => getCalendarDates(schoolId, params),
    enabled: enabled && !!schoolId && !!params.academicYearId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

export function useCalendarStats(schoolId: string, academicYearId: string, enabled = true) {
  return useQuery<CalendarSummaryDto, Error>({
    queryKey: calendarKeys.stats(schoolId, academicYearId),
    queryFn: () => getCalendarStats(schoolId, academicYearId),
    enabled: enabled && !!schoolId && !!academicYearId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

// ============================================================================
// ACADEMIC SESSION QUERY HOOKS
// ============================================================================

export function useAcademicSessions(schoolId: string, academicYearId?: string, enabled = true) {
  return useQuery<AcademicSessionListResponseDto, Error>({
    queryKey: calendarKeys.sessionList(schoolId, academicYearId),
    queryFn: () => getAcademicSessions(schoolId, academicYearId),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

// ============================================================================
// CALENDAR GENERATION MUTATION
// ============================================================================

export function useGenerateCalendar(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<
    GenerateCalendarResult,
    Error,
    { yearId: string; data: GenerateCalendarBody }
  >({
    mutationFn: ({ yearId, data }) => generateCalendar(schoolId, yearId, data),
    onSuccess: (result) => {
      // NET-6 (#752): one invalidation. `calendarKeys.all` covers the dates,
      // calendars and sessions; invalidating each first refetched the same
      // queries again, cancelling the fetch before (5 calendar-dates reads).
      queryClient.invalidateQueries({ queryKey: calendarKeys.all })
      toast.success(
        `Calendar generated: ${result.instructionalDays} instructional days, ` +
        `${result.holidays} holidays, ${result.weekends} weekends`
      )
      if (result.warnings?.length > 0) {
        result.warnings.forEach(w => toast.warning(w, { duration: 10000 }))
      }
    },
    onError: (error) => { toast.error(extractApiErrorMessage(error)) },
  })
}

/**
 * Fetch locale-specific public holidays for calendar generation.
 * Returns holidays from the backend holiday data registry.
 */
export function useLocaleHolidays(
  schoolId: string,
  locale: string,
  startDate: string,
  endDate: string,
  enabled = true,
) {
  return useQuery<LocaleHolidayResponse, Error>({
    queryKey: [...calendarKeys.all, 'holidays', locale, startDate, endDate] as const,
    queryFn: () => getLocaleHolidays(schoolId, locale, startDate, endDate),
    enabled: enabled && !!schoolId && !!locale && !!startDate && !!endDate,
    staleTime: 30 * 60 * 1000, // Holiday data is static — cache 30 min
    refetchOnWindowFocus: false,
  })
}

// ============================================================================
// CALENDAR DATE MUTATION HOOKS
// ============================================================================

/**
 * Update a single CalendarDate.
 *
 * ## Cache-invalidation contract (Sprint C4-FE §3.8)
 *
 * **This hook invalidates `calendarKeys.all` AND seeds the per-date cache.**
 * It does NOT need to invalidate `calendarBlockKeys.*` — per-day operator
 * edits don't change the parent CalendarBlock envelope (blockId / blockName /
 * blockDescriptor / subEventName stay denormalized on the date row regardless
 * of what eventType the operator picks).
 *
 * The reverse direction IS load-bearing: block writes (create/update/delete
 * in `useCalendarBlocks`) invalidate `calendarKeys.all` because the backend
 * mutates child CalendarDate rows. See `useCalendarBlocks.ts` for that side.
 *
 * If a future change introduces backend logic that mutates the parent block
 * on per-day edit (e.g. auto-recomputing block.childDateCount when a day is
 * removed from the range), this hook must also invalidate
 * `calendarBlockKeys.list(schoolId, academicYearId)`.
 */
export function useUpdateCalendarDate(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<CalendarDateResponseDto, Error, { date: string; data: UpdateCalendarDateDto }>({
    mutationFn: ({ date, data }) => updateCalendarDate(schoolId, date, data),
    onSuccess: (result, variables) => {
      queryClient.setQueryData(calendarKeys.date(schoolId, variables.date), result)
      // NET-6: one invalidation (`calendarKeys.all` covers the dates), and not
      // of the day just seeded from the response.
      const seeded = JSON.stringify(calendarKeys.date(schoolId, variables.date))
      queryClient.invalidateQueries({ queryKey: calendarKeys.all, predicate: (q) => JSON.stringify(q.queryKey) !== seeded })
    },
    onError: (error) => { toast.error(extractApiErrorMessage(error)) },
  })
}

// ============================================================================
// ACADEMIC SESSION MUTATION HOOKS
// ============================================================================

export function useCreateAcademicSession(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<AcademicSessionResponseDto, Error, CreateAcademicSessionDto>({
    mutationFn: (data) => createAcademicSession(schoolId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: calendarKeys.sessions(schoolId) })
      toast.success('Session created')
    },
    onError: (error) => { toast.error(extractApiErrorMessage(error)) },
  })
}

const gradingPeriodsKey = (schoolId: string, yearId: string) => ['grading-periods', schoolId, yearId] as const

export interface TermUpdate {
  sessionId: string
  session: UpdateAcademicSessionDto
  /** The term's grading period, kept in step with its name and dates. */
  gradingPeriodId?: string
  gradingPeriod?: { name?: string; startDate?: string; endDate?: string }
}

/** Edits a term (academic session) and the grading period paired with it. */
export function useUpdateTerm(schoolId: string, yearId: string) {
  const queryClient = useQueryClient()
  return useMutation<void, Error, TermUpdate>({
    mutationFn: async ({ sessionId, session, gradingPeriodId, gradingPeriod }) => {
      if (Object.keys(session).length > 0) await updateAcademicSession(schoolId, sessionId, session, REFUSAL_SHOWN)
      if (gradingPeriodId && gradingPeriod && Object.keys(gradingPeriod).length > 0) {
        await updateGradingPeriod(schoolId, yearId, gradingPeriodId, gradingPeriod, REFUSAL_SHOWN)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: calendarKeys.sessions(schoolId) })
      queryClient.invalidateQueries({ queryKey: gradingPeriodsKey(schoolId, yearId) })
    },
  })
}

/**
 * Deletes a term, then retires its grading period. The backend has no
 * grading-period delete, so the period is marked inactive (`isActive: false`).
 */
export function useDeleteTerm(schoolId: string, yearId: string) {
  const queryClient = useQueryClient()
  return useMutation<void, Error, { sessionId: string; gradingPeriodId?: string }>({
    mutationFn: async ({ sessionId, gradingPeriodId }) => {
      await deleteAcademicSession(schoolId, sessionId, REFUSAL_SHOWN)
      if (gradingPeriodId) await updateGradingPeriod(schoolId, yearId, gradingPeriodId, { isActive: false }, REFUSAL_SHOWN)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: calendarKeys.sessions(schoolId) })
      queryClient.invalidateQueries({ queryKey: gradingPeriodsKey(schoolId, yearId) })
    },
  })
}

/** Retires a grading period that has no term (marks it inactive; there is no delete). */
export function useRetireGradingPeriod(schoolId: string, yearId: string) {
  const queryClient = useQueryClient()
  return useMutation<unknown, Error, string>({
    mutationFn: (gradingPeriodId) => updateGradingPeriod(schoolId, yearId, gradingPeriodId, { isActive: false }, REFUSAL_SHOWN),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: gradingPeriodsKey(schoolId, yearId) })
    },
  })
}

// ============================================================================
// HOLIDAYS (per academic year)
// ============================================================================

const holidaysKey = (schoolId: string, yearId: string) => ['holidays', schoolId, yearId] as const

export function useHolidays(schoolId: string, yearId: string | undefined) {
  return useQuery({
    queryKey: holidaysKey(schoolId, yearId ?? ''),
    queryFn: () => getHolidays(schoolId, yearId as string),
    enabled: !!schoolId && !!yearId,
    staleTime: 60 * 1000,
  })
}

export function useCreateHoliday(schoolId: string, yearId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateHolidayDto) => createHoliday(schoolId, yearId, data, REFUSAL_SHOWN),
    onSettled: () => queryClient.invalidateQueries({ queryKey: holidaysKey(schoolId, yearId) }),
  })
}

export function useDeleteHoliday(schoolId: string, yearId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (holidayId: string) => deleteHoliday(schoolId, yearId, holidayId, REFUSAL_SHOWN),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: holidaysKey(schoolId, yearId) }),
  })
}

/** The archetype's holiday list for a BS year; off until the region and year are known. */
export function useHolidaySeeds(params: { archetype?: string; region?: string; year?: number }, enabled: boolean) {
  return useQuery({
    queryKey: ['holiday-seeds', params.archetype ?? '', params.region ?? '', params.year ?? 0],
    queryFn: () => getHolidaySeeds({ archetype: params.archetype, region: params.region as string, year: params.year as number }),
    enabled: enabled && !!params.region && !!params.year,
    staleTime: 60 * 60 * 1000,
  })
}
