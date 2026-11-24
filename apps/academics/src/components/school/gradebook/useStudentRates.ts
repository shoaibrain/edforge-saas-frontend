import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { usePermission } from '@edforge/abac'
import { getAttendanceStudentTrends, type StudentAttendanceTrend } from '../../../services/academics.service'

/** The student-trends endpoint reads at most 50 ids a call. */
const CHUNK = 50

/** Each student's attendance between two days (rate, school days, days absent), read 50 students at a time. */
export function useStudentTrends(schoolId: string, studentIds: readonly string[], from: string, to: string, enabled = true): { trends: Map<string, StudentAttendanceTrend>; isLoading: boolean } {
  const chunks = useMemo(() => {
    const ids = [...new Set(studentIds)].sort()
    const out: string[][] = []
    for (let i = 0; i < ids.length; i += CHUNK) out.push(ids.slice(i, i + CHUNK))
    return out
  }, [studentIds])
  const canViewAttendance = usePermission('view', 'attendance', schoolId)
  const queries = useQueries({
    queries: chunks.map((chunk) => ({
      queryKey: ['attendance', 'studentTrends', schoolId, chunk.join(','), from, to],
      queryFn: ({ signal }: { signal: AbortSignal }) => getAttendanceStudentTrends(schoolId, chunk, from, to, signal),
      enabled: enabled && canViewAttendance && !!schoolId && !!from && !!to,
      staleTime: 10 * 60 * 1000,
    })),
  })
  const stamp = queries.map((q) => q.dataUpdatedAt).join(',')
  const trends = useMemo(() => {
    const map = new Map<string, StudentAttendanceTrend>()
    for (const q of queries) for (const [id, trend] of Object.entries(q.data ?? {})) map.set(id, trend)
    return map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp])
  return { trends, isLoading: queries.some((q) => q.isLoading) }
}

/** Each student's attendance rate between two days, capped at 100. */
export function useStudentRates(schoolId: string, studentIds: readonly string[], from: string, to: string, enabled = true): { rates: Map<string, number>; isLoading: boolean } {
  const { trends, isLoading } = useStudentTrends(schoolId, studentIds, from, to, enabled)
  const rates = useMemo(() => new Map([...trends].map(([id, tr]) => [id, Math.min(100, tr.rate)])), [trends])
  return { rates, isLoading }
}
