/**
 * Whether a day is a school day, and the holiday's name when it is not
 * (#1051): the school-calendar ledger for that one day, the same rule the
 * calendar and attendance use (the school's closures, then its week).
 */
import { useQuery } from '@tanstack/react-query'
import { readApiError } from '@edforge/api-client'
import { apiGet } from '../lib/api'

export interface DayStatus {
  school: boolean
  /** The closed day's name ("Bibah Panchami"), when it has one. */
  name: string | null
  reason: string | null
}

interface LedgerDay {
  date: string
  isInstructionalDay: boolean
  reason?: string
  name?: string
}

export const dayStatusKey = (schoolId: string, day: string) => ['school-day-status', schoolId, day] as const

/** Undefined while it loads; null when it can't be read (outside a year, or refused), so nothing is hidden on a guess. */
export function useDayStatus(schoolId: string | null | undefined, day: string, enabled = true): DayStatus | null | undefined {
  const query = useQuery({
    queryKey: dayStatusKey(schoolId ?? '', day),
    queryFn: async (): Promise<DayStatus | null> => {
      try {
        const res = await apiGet<{ days: LedgerDay[] }>('/academics/attendance/school-calendar', { schoolId: schoolId!, from: day, to: day })
        const d = res.days.find((x) => x.date.slice(0, 10) === day)
        return d ? { school: d.isInstructionalDay, name: d.name ?? null, reason: d.reason ?? null } : null
      } catch (err) {
        const status = readApiError(err).status
        if (status === 404 || status === 403) return null
        throw err
      }
    },
    enabled: enabled && !!schoolId && !!day,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  })
  return query.isError ? null : query.data
}

export type SchoolCalendarDay = LedgerDay

/** Map of ISO date -> school-calendar ledger entry for a date range, or empty map on failure. */
export function useSchoolCalendarRange(schoolId: string | null | undefined, from: string, to: string, enabled = true) {
  return useQuery<Map<string, LedgerDay>>({
    queryKey: ['school-calendar-range', schoolId ?? '', from, to],
    queryFn: async () => {
      try {
        const res = await apiGet<{ days: LedgerDay[] }>('/academics/attendance/school-calendar', { schoolId: schoolId!, from, to })
        return new Map(res.days.map((d) => [d.date.slice(0, 10), d]))
      } catch (err) {
        const status = readApiError(err).status
        if (status === 404 || status === 403) return new Map()
        throw err
      }
    },
    enabled: enabled && !!schoolId && !!from && !!to && from <= to,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  })
}
