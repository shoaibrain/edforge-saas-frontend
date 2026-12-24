/**
 * The reads behind office staff's Today: their own leave and the school's days
 * ahead. Nothing about other people or the school's figures.
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useOwnAccount, useStaffMemberLeave } from '@edforge/api-client/hooks'
import { addIsoDays } from '@edforge/date-utils'
import { getCalendarDates } from '../../../services/calendar.service'
import { datesBetween } from './model/parent-today'
import { ownLeaveRows, weekRows } from './model/staff-today'

/** How far ahead a change to the person's days is worth saying. */
const AHEAD = 13

export function useStaffToday(schoolId: string, today: string, userId: string) {
  const own = useOwnAccount(userId)
  const staffId = own.state === 'ready' ? own.data?.staffId : undefined
  const leave = useStaffMemberLeave(staffId)
  const from = addIsoDays(today, 1)
  const until = addIsoDays(today, AHEAD)
  const calendar = useQuery({
    queryKey: ['calendar-dates', schoolId, from, until],
    queryFn: () => getCalendarDates(schoolId, { startDate: from, endDate: until, limit: 100 }),
    staleTime: 5 * 60_000,
  })

  const week = useMemo(() => {
    const read = new Map((calendar.data?.items ?? []).map((d) => [d.date.slice(0, 10), d]))
    return weekRows(datesBetween(from, until).flatMap((date) => {
      const day = read.get(date)
      return day ? [{ date, isHoliday: day.isHoliday, events: day.calendarEvents ?? [] }] : []
    }))
  }, [calendar.data, from, until])

  // A sign-in with no staff record has no leave to read, which is not a failure.
  const noRecord = own.state === 'ready' && !staffId
  return {
    leave: {
      loading: own.state === 'loading' || (!!staffId && leave.state === 'loading'),
      failed: own.state === 'failed' || leave.state === 'failed',
      none: noRecord || leave.state === 'off',
      rows: leave.state === 'ready' ? ownLeaveRows(leave.data?.items ?? [], today) : [],
      retry: () => (own.state === 'failed' ? own.refetch() : leave.refetch()),
    },
    week: {
      loading: calendar.isLoading,
      failed: calendar.isError,
      rows: week,
      retry: () => void calendar.refetch(),
    },
  }
}
