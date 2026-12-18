/**
 * The leave the leave board reads, on a phone and on a desktop alike (W2-E3,
 * S3-18): the window around today, and the month on show when it falls
 * outside it, merged by `mergeLeaves`, with one loaded / failed / cut-short
 * state and one retry.
 */
import { useMemo } from 'react'
import { mergeLeaves } from '../lib/people'
import { rosterLeaveWindow, useSchoolLeave } from './usePeopleData'

export function useBoardLeave(schoolId: string | null | undefined, month: { from: string; to: string }, today: string, enabled: boolean) {
  const around = rosterLeaveWindow(today)
  const inWindow = month.from >= around.from && month.to <= around.to
  const monthQuery = useSchoolLeave(schoolId, month.from, month.to, enabled && !inWindow)
  const windowQuery = useSchoolLeave(schoolId, around.from, around.to, enabled)
  const leaves = useMemo(() => mergeLeaves(windowQuery.data?.items, inWindow ? undefined : monthQuery.data?.items), [windowQuery.data, monthQuery.data, inWindow])
  return {
    leaves,
    isSuccess: windowQuery.isSuccess && (inWindow || monthQuery.isSuccess),
    isError: windowQuery.isError || (!inWindow && monthQuery.isError),
    truncated: !!windowQuery.data?.truncated || (!inWindow && !!monthQuery.data?.truncated),
    /** When the board's leave was read (the older read when the month is outside the window), for its FreshLine. */
    asOf: (inWindow ? windowQuery.dataUpdatedAt : Math.min(windowQuery.dataUpdatedAt, monthQuery.dataUpdatedAt)) || null,
    refetch: () => {
      void windowQuery.refetch()
      if (!inWindow) void monthQuery.refetch()
    },
  }
}
