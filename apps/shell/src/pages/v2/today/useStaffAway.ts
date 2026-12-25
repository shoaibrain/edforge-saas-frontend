/**
 * The reads behind "Staff away": today's approved leave and the office's marks
 * (the same queries as the day, so the cache is shared), the staff list for
 * names and subjects, the staff summary for "44 of 48 in today", and the
 * school's calendar for when each person is back.
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLeaveForToday, useStaffAttendance, useStaffList, useStaffSummary, type LeaveReturnTime } from '@edforge/api-client/hooks'
import { useFeature } from '@edforge/api-client/features'
import { getCalendarDates } from '@/services/calendar.service'
import { useAllRows } from './useAllRows'
import { staffAwayView, type StaffAwayView, type StaffName } from './model/staff-away'

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

export type StaffAway = { state: 'off' | 'loading' } | { state: 'failed'; retry: () => void } | { state: 'ready'; view: StaffAwayView | null }

export function useStaffAway(schoolId: string, today: string, { canRead }: { canRead: boolean }): StaffAway {
  const { away } = useLeaveForToday(schoolId, today, { canRead })
  const marks = useStaffAttendance(schoolId, { from: today, to: today }, { canRead })
  const staff = useAllRows(useStaffList(schoolId, { limit: 100 }, { canRead }))
  const summary = useStaffSummary(schoolId, { canRead })
  const returnTimes = useFeature('acadLeaveReturnTime')
  const last = away.data?.items.reduce((m, l) => (l.endDate > m ? l.endDate : m), today) ?? today
  const until = addDays(last, 31)
  const days = useQuery({
    queryKey: ['calendar-dates', schoolId, today, until],
    queryFn: () => getCalendarDates(schoolId, { startDate: today, endDate: until, limit: 100 }),
    enabled: canRead && !!schoolId && away.state === 'ready',
    staleTime: 5 * 60_000,
  })

  return useMemo<StaffAway>(() => {
    if (!canRead) return { state: 'off' }
    const reads = [away, marks, staff, summary]
    if (reads.some((r) => r.state === 'failed')) return { state: 'failed', retry: () => reads.forEach((r) => r.refetch()) }
    if (reads.some((r) => r.state === 'loading')) return { state: 'loading' }
    // Marks are optional: a school that doesn't keep staff attendance still sees who is on leave.
    if ([away, staff, summary].some((r) => r.state !== 'ready')) return { state: 'off' }
    const names = new Map<string, StaffName>(staff.rows.map((p) => [p.staffId, { staffId: p.staffId, name: `${p.firstName} ${p.lastSurname}`, title: p.title, photoUrl: p.photoUrl }]))
    const day = marks.data?.enabled ? marks.data.days.find((d) => d.date === today) : undefined
    const marked = new Set(day?.entries.map((e) => e.staffId))
    const onLeave = new Set(away.data?.items.map((l) => l.staffId))
    const notIn = marked.size > 0 ? [...names.values()].filter((p) => !marked.has(p.staffId) && !onLeave.has(p.staffId)) : []
    const schoolDays = days.data ? new Set(days.data.items.filter((d) => d.isInstructionalDay).map((d) => d.date)) : undefined
    const s = summary.data
    const view = staffAwayView({
      today,
      // The return time is read only where the school's switch for it is on.
      away: (away.data?.items ?? []).map((l: (typeof away.data & {})['items'][number] & LeaveReturnTime) => ({ ...l, returnTime: returnTimes ? l.returnTime : undefined })),
      notIn,
      staff: names,
      schoolDays,
      inToday: s && s.notSignedInToday !== undefined ? { in: s.total - s.notSignedInToday, of: s.total } : undefined,
    })
    return { state: 'ready', view }
  }, [canRead, away, marks, staff.state, staff.rows, staff.refetch, summary, days.data, today, returnTimes])
}
