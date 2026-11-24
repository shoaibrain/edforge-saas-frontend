/**
 * Names for the staff, students, courses and classrooms on a page of audit
 * entries: one request per distinct record, cached by id, so twenty entries
 * about the same classroom read it once. A record that can't be read stays
 * unnamed and the caller shows its generic label.
 */

import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { recordRefKey, type RecordRef } from '@/lib/audit-subjects'
import { getRecordName } from '@/services/record-names.service'

export const recordNameKeys = {
  one: (ref: RecordRef) => ['record-name', ref.kind, ref.schoolId ?? '', ref.id] as const,
}

export type RecordNameOf = (ref: RecordRef) => string | undefined

const namesOf = (results: ReadonlyArray<{ data?: string | null }>) => results.map((r) => r.data ?? undefined)

export function useRecordNames(refs: readonly RecordRef[]): RecordNameOf {
  const unique = useMemo(() => {
    const byKey = new Map(refs.map((ref) => [recordRefKey(ref), ref]))
    return [...byKey.values()]
  }, [refs])

  const names = useQueries({
    queries: unique.map((ref) => ({
      queryKey: recordNameKeys.one(ref),
      queryFn: () => getRecordName(ref),
      staleTime: 10 * 60_000,
      retry: false,
    })),
    combine: namesOf,
  })

  return useMemo(() => {
    const byKey = new Map(unique.map((ref, i) => [recordRefKey(ref), names[i]]))
    return (ref: RecordRef) => byKey.get(recordRefKey(ref))
  }, [unique, names])
}
