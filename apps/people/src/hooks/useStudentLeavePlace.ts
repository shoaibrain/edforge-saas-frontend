/**
 * What the Students part of the Leave page reads: every request waiting, the
 * approved leave from the month shown on, and the school's closed days. The
 * server's requests carry no names, so the roster is read a page at a time
 * until everyone asking is on it.
 */
import { useEffect, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useStudentLeaveQueue, useStudentList } from '@edforge/api-client/hooks'
import { studentLeaveKeys } from '@edforge/api-client/school-life'
import { studentLeaveRows, type Closures, type SchoolMonth } from '../lib/people'
import { useSchoolClosures } from './usePeopleData'

export function useStudentLeavePlace(schoolId: string, month: SchoolMonth, today: string) {
  const client = useQueryClient()
  const waiting = useStudentLeaveQueue(schoolId, { status: 'pending' })
  const approved = useStudentLeaveQueue(schoolId, { status: 'approved', from: month.from < today ? month.from : today })
  const closed = useSchoolClosures(schoolId, month.from, month.to)
  const leaves = useMemo(() => [...(waiting.data?.items ?? []), ...(approved.data?.items ?? [])], [waiting.data, approved.data])
  const roster = useStudentList(schoolId, { include: ['classSection'], limit: 200 }, { canRead: leaves.length > 0 })
  const students = useMemo(() => new Map(roster.rows.map((s) => [s.studentId, s])), [roster.rows])
  const rows = useMemo(() => studentLeaveRows(leaves, students), [leaves, students])

  const reading = roster.state === 'loading' || (roster.hasMore && !roster.moreFailed)
  const unnamed = rows.some((r) => !r.name) && reading
  const { loadMore, loadingMore } = roster
  useEffect(() => {
    if (unnamed && !loadingMore) loadMore()
  }, [unnamed, loadingMore, loadMore])

  const states = [waiting.state, approved.state]
  const isError = states.some((s) => s !== 'ready' && s !== 'loading')
  return {
    rows,
    isError,
    isLoading: !isError && (states.includes('loading') || closed.isLoading || unnamed),
    asOf: client.getQueryState(studentLeaveKeys.queue({ schoolId, status: 'pending' }))?.dataUpdatedAt || null,
    closures: useMemo<Closures>(() => new Map((closed.data ?? []).map((c) => [c.day, c.name])), [closed.data]),
    closuresKnown: !!closed.data,
    refetch: () => {
      waiting.refetch()
      approved.refetch()
      void closed.refetch()
    },
  }
}
