import type { QueryClient } from '@tanstack/react-query'
import { bellScheduleKeys } from '@/hooks/useBellSchedules'
import { calendarKeys } from '@/hooks/useCalendar'
import { resetSchoolTimetable } from '@/hooks/useSchoolTimetable'
import { shiftProfileKeys } from '@/hooks/useShiftProfile'

export function invalidateAfterBellWrite(queryClient: QueryClient, schoolId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: bellScheduleKeys.list(schoolId) }),
    queryClient.invalidateQueries({ queryKey: shiftProfileKeys.school(schoolId) }),
    resetSchoolTimetable(queryClient, schoolId),
  ])
}

export function invalidateAfterCalendarDateBellWrite(queryClient: QueryClient, schoolId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: calendarKeys.all }),
    queryClient.invalidateQueries({ queryKey: shiftProfileKeys.school(schoolId) }),
    resetSchoolTimetable(queryClient, schoolId),
  ])
}

/** A holiday or break block: the ledger and calendar reads it always refreshed, plus the day's bell. */
export function invalidateAfterBlockWrite(queryClient: QueryClient, schoolId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['school-calendar-ledger'] }),
    queryClient.invalidateQueries({ queryKey: calendarKeys.all }),
    queryClient.invalidateQueries({ queryKey: shiftProfileKeys.school(schoolId) }),
  ])
}
