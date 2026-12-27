/** The signed-in teacher's own lessons and the school day's periods: nothing of anyone else's. */
import { useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useClassPeriods } from '../../../../hooks/useClassPeriods'
import { useTimetableRange } from '../../../../hooks/useTimetableRange'
import { getMyTimetable } from '../../../../services/home.service'
import { bellShape } from './model'

export function useMyWeek(schoolId: string, week: { from: string; to: string }, date: string, ranged: boolean, enabled: boolean) {
  const range = useTimetableRange(schoolId, { ...week, scope: 'me' }, enabled)
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = range
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, isError, fetchNextPage])
  // A school with no ranged read yet has today's lessons only.
  const today = useQuery({ queryKey: ['timetable', 'mine', schoolId], queryFn: () => getMyTimetable(schoolId), enabled: enabled && !ranged && !!schoolId, staleTime: 60 * 1000, refetchOnWindowFocus: false })
  const bells = useClassPeriods(schoolId, enabled)
  const lessons = useMemo(() => (ranged ? range.items : (today.data?.periods ?? [])), [ranged, range.items, today.data])
  const shape = useMemo(() => bellShape(bells.data?.items ?? [], lessons), [bells.data, lessons])
  const read = ranged ? range : today
  return {
    shape,
    lessons,
    day: (ranged ? range.items.filter((p) => p.date === date) : [...lessons]).sort((x, y) => (x.startTime ?? '').localeCompare(y.startTime ?? '')),
    loading: enabled && (read.isLoading || bells.isLoading || (ranged && !!hasNextPage && !isError)),
    failed: enabled && ((read.isError && (!read.data || (ranged && !!hasNextPage))) || (bells.isError && !bells.data)),
    retry: () => {
      if (ranged) void (hasNextPage ? fetchNextPage() : range.refetch())
      else void today.refetch()
      if (bells.isError) void bells.refetch()
    },
  }
}
