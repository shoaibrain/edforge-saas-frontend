/**
 * The school's closed days in a range (#1051): holidays and other days off
 * from the school-calendar ledger, by date, with their names. Empty while it
 * loads or when it can't be read, so the week falls back to the school week.
 */
import { useQuery } from '@tanstack/react-query'
import { apiGet } from '../lib/api'

interface LedgerDay {
  date: string
  isInstructionalDay: boolean
  reason?: string
  name?: string
}

export function useWeekClosures(schoolId: string | null | undefined, from: string, to: string): ReadonlyMap<string, string | null> {
  const query = useQuery({
    queryKey: ['school-day-status', schoolId ?? '', from, to],
    queryFn: async () => {
      const res = await apiGet<{ days: LedgerDay[] }>('/academics/attendance/school-calendar', { schoolId, from, to })
      return new Map(
        res.days.filter((d) => !d.isInstructionalDay && d.reason !== 'weekend').map((d) => [d.date.slice(0, 10), d.name ?? null] as const),
      )
    },
    enabled: !!schoolId && !!from && !!to,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  })
  return query.data ?? EMPTY
}

const EMPTY: ReadonlyMap<string, string | null> = new Map()

interface ClassPeriodLite {
  periodId: string
  classPeriodName: string
  startTime?: string
  endTime?: string
  sortOrder?: number
  periodSet?: string | null
}

/** The school's class periods, for the times on a teacher's week; empty until read. */
export function useClassPeriods(schoolId: string | null | undefined): readonly ClassPeriodLite[] {
  const query = useQuery({
    queryKey: ['class-periods', 'list', schoolId ?? ''],
    queryFn: () => apiGet<{ items: ClassPeriodLite[] }>(`/schools/${schoolId}/class-periods`),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
  return query.data?.items ?? NO_PERIODS
}

const NO_PERIODS: readonly ClassPeriodLite[] = []
