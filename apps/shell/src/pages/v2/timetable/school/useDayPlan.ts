/** The day's plan: every page of the school's timetable, with lunch from the class periods. */
import { useEffect, useMemo } from 'react'
import { readApiError } from '@edforge/api-client'
import { useClassPeriods } from '../../../../hooks/useClassPeriods'
import { useSchoolTimetable } from '../../../../hooks/useSchoolTimetable'
import { dayPlan, type Sitting } from './model'
import type { ClassOf } from './classes'

export function useDayPlan(schoolId: string, date: string, sittings: readonly Sitting[], enabled: boolean, classes: ReadonlyMap<string, ClassOf>) {
  const day = useSchoolTimetable(schoolId, date, enabled)
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = day
  // The wall says how many lessons the whole school has, so it waits for the last page.
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, isError, fetchNextPage])
  const bells = useClassPeriods(schoolId)
  const plan = useMemo(() => {
    const breaks = (bells.data?.items ?? []).filter((p) => p.periodType === 'lunch').map((p) => ({ start: p.startTime, end: p.endTime }))
    return dayPlan(day.data?.pages.flatMap((p) => p.periods) ?? [], breaks, sittings, classes)
  }, [day.data, bells.data, sittings, classes])
  const loading = day.isPending || bells.isPending || (hasNextPage && !isError)
  return {
    plan,
    loading,
    refused: isError && readApiError(day.error).status === 403,
    // A later page that failed leaves part of the school: none of it is shown as the whole.
    failed: isError && (!day.data || !!hasNextPage),
    retry: () => void (hasNextPage ? fetchNextPage() : day.refetch()),
  }
}
