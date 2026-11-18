import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { getAttendanceStudentTrends } from '../../../services/academics.service'

/** The student-trends endpoint reads at most 50 ids a call. */
const CHUNK = 50

/** Each student's attendance rate between two days, read 50 students at a time. */
export function useStudentRates(schoolId: string, studentIds: readonly string[], from: string, to: string): { rates: Map<string, number>; isLoading: boolean } {
  const chunks = useMemo(() => {
    const ids = [...new Set(studentIds)].sort()
    const out: string[][] = []
    for (let i = 0; i < ids.length; i += CHUNK) out.push(ids.slice(i, i + CHUNK))
    return out
  }, [studentIds])
  const queries = useQueries({
    queries: chunks.map((chunk) => ({
      queryKey: ['attendance', 'studentTrends', schoolId, chunk.join(','), from, to],
      queryFn: ({ signal }: { signal: AbortSignal }) => getAttendanceStudentTrends(schoolId, chunk, from, to, signal),
      enabled: !!schoolId && !!from && !!to,
      staleTime: 10 * 60 * 1000,
    })),
  })
  const stamp = queries.map((q) => q.dataUpdatedAt).join(',')
  const rates = useMemo(() => {
    const map = new Map<string, number>()
    for (const q of queries) for (const [id, trend] of Object.entries(q.data ?? {})) map.set(id, Math.min(100, trend.rate))
    return map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp])
  return { rates, isLoading: queries.some((q) => q.isLoading) }
}
