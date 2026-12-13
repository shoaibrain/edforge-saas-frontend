import type { QueryClient } from '@tanstack/react-query'
import { calendarKeys } from '@/hooks/useCalendar'
import { resetSchoolTimetable } from '@/hooks/useSchoolTimetable'
import { bellScheduleKeys, shiftProfileKeys } from './keys'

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

/** A holiday or break block: the ledger and calendar reads it always refreshed, the day's bell, and the timetable from page 1. */
export function invalidateAfterBlockWrite(queryClient: QueryClient, schoolId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['school-calendar-ledger'] }),
    queryClient.invalidateQueries({ queryKey: calendarKeys.all }),
    queryClient.invalidateQueries({ queryKey: shiftProfileKeys.school(schoolId) }),
    resetSchoolTimetable(queryClient, schoolId),
  ])
}
