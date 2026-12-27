/**
 * The student's or parent's Today (SET-B10, C1): the server resolves the day's
 * bell for the child's grade through `GET /shift-profile`. A parent or student
 * cannot read the timetable route (403 `TIMETABLE_STAFF_ONLY`), so this is the
 * one source for what today looks like. `null` means the date has no calendar
 * row, not a failure.
 */
import { useEffect, useState } from 'react'
import { schoolToday } from '@edforge/date-utils'
import type { ShiftProfileResponseDto } from '@edforge/types/scheduling'
import { useShiftProfile } from './useShiftProfile'
import { clockIn, weekdayOf } from '../lib/teacher-day'
import { useSchoolZone } from './useSchoolZone'

export function usePortalShiftDay(schoolId: string, gradeLevel?: string) {
  const { zone } = useSchoolZone()
  const date = schoolToday(zone)
  const query = useShiftProfile(schoolId, date, gradeLevel)
  const [now, setNow] = useState(() => clockIn(zone))

  useEffect(() => {
    setNow(clockIn(zone))
    const timer = setInterval(() => setNow(clockIn(zone)), 60_000)
    return () => clearInterval(timer)
  }, [zone])

  return {
    profile: query.data ?? null,
    date,
    now,
    weekday: weekdayOf(date),
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}

export type PortalShiftDay = ReturnType<typeof usePortalShiftDay>
export type { ShiftProfileResponseDto }
