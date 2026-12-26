/**
 * useStudentNames — resolve student ids to names for finance activity lists,
 * one keyed student-account read per student (the account carries the
 * academics name). Names the caller already knows are not fetched.
 */

import { useQueries } from '@tanstack/react-query'
import { useMemo } from 'react'
import { getStudentAccounts } from '../services/invoices.service'

export const studentNameKeys = {
  one: (schoolId: string, studentId: string) => ['finance', 'student-name', schoolId, studentId] as const,
}

export function useStudentNames(
  schoolId: string,
  studentIds: Array<string | undefined | null>,
  known: Record<string, string> = {},
): { names: Record<string, string | undefined>; loading: boolean; failed: string[]; retry: () => void } {
  const ids = useMemo(
    () => Array.from(new Set(studentIds.filter((id): id is string => !!id && !known[id]))).sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [studentIds.join('|'), Object.keys(known).join('|')],
  )
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: studentNameKeys.one(schoolId, id),
      queryFn: async () => (await getStudentAccounts(schoolId, { studentId: id })).items[0]?.studentName ?? null,
      enabled: !!schoolId,
      staleTime: 10 * 60_000,
      retry: false,
    })),
  })
  const loading = results.some((r) => r.isLoading)
  const names = useMemo(() => {
    const out: Record<string, string | undefined> = { ...known }
    ids.forEach((id, i) => {
      out[id] = results[i]?.data ?? undefined
    })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, results.map((r) => r.data).join('|'), Object.values(known).join('|')])
  // A name that did not load is not a student with no record.
  const failed = ids.filter((_, i) => results[i]?.isError && results[i]?.data === undefined)
  const retry = () => results.forEach((r) => void (r.isError && r.refetch()))
  return { names, loading, failed, retry }
}
