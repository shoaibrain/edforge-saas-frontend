/**
 * What the Leave place reads, on a phone and on a desktop alike (W2-E3,
 * S3-18): the leave and the school's closed days in the window around today,
 * and in the month on show when it falls outside it, merged, with one
 * loaded / failed / cut-short state and one retry. Without the closed days
 * the page still opens; `closuresKnown` says for which dates they were read.
 */
import { useMemo } from 'react'
import { mergeLeaves, type Closures } from '../lib/people'
import { rosterLeaveWindow, useSchoolClosures, useSchoolLeave } from './usePeopleData'

export function useBoardLeave(schoolId: string | null | undefined, month: { from: string; to: string }, today: string, enabled: boolean) {
  const around = rosterLeaveWindow(today)
  const inWindow = month.from >= around.from && month.to <= around.to
  const monthQuery = useSchoolLeave(schoolId, month.from, month.to, enabled && !inWindow)
  const windowQuery = useSchoolLeave(schoolId, around.from, around.to, enabled)
  const monthClosed = useSchoolClosures(schoolId, month.from, month.to, enabled && !inWindow)
  const windowClosed = useSchoolClosures(schoolId, around.from, around.to, enabled)
  const leaves = useMemo(() => mergeLeaves(windowQuery.data?.items, inWindow ? undefined : monthQuery.data?.items), [windowQuery.data, monthQuery.data, inWindow])
  const closures = useMemo<Closures>(() => new Map([...(windowClosed.data ?? []), ...(inWindow ? [] : (monthClosed.data ?? []))].map((c) => [c.day, c.name])), [windowClosed.data, monthClosed.data, inWindow])
  const within = (span: { from: string; to: string }, from: string, to: string) => from >= span.from && to <= span.to
  return {
    leaves,
    isSuccess: windowQuery.isSuccess && (inWindow || monthQuery.isSuccess) && !windowClosed.isLoading && (inWindow || !monthClosed.isLoading),
    isError: windowQuery.isError || (!inWindow && monthQuery.isError),
    truncated: !!windowQuery.data?.truncated || (!inWindow && !!monthQuery.data?.truncated),
    /** When the leave was read (the older read when the month is outside the window). */
    asOf: (inWindow ? windowQuery.dataUpdatedAt : Math.min(windowQuery.dataUpdatedAt, monthQuery.dataUpdatedAt)) || null,
    closures,
    closuresKnown: (from: string, to: string) => (!!windowClosed.data && within(around, from, to)) || (!inWindow && !!monthClosed.data && within(month, from, to)),
    refetch: () => {
      void windowQuery.refetch()
      void windowClosed.refetch()
      if (inWindow) return
      void monthQuery.refetch()
      void monthClosed.refetch()
    },
  }
}
