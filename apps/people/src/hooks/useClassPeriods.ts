import { useQuery } from '@tanstack/react-query'
import { apiGet } from '../lib/api'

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
