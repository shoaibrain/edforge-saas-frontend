/** The school's students by id, for the grade and class beside a bed. */
import { useEffect, useMemo } from 'react'
import { useStudentList } from '@edforge/api-client/hooks'

export function useRoll(schoolId: string) {
  const { rows, hasMore, loadingMore, loadMore } = useStudentList(schoolId, { include: ['classSection'], limit: 200 })
  // A residence holds more students than one page of the roll.
  useEffect(() => {
    if (hasMore && !loadingMore) loadMore()
  }, [hasMore, loadingMore, loadMore])
  return useMemo(() => new Map(rows.map((s) => [s.studentId, s])), [rows])
}
