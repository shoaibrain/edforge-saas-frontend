/**
 * The reads behind a teacher's Today: their own timetable for today, the
 * school's bell (with today's own times) and their classes' attendance.
 */
import { useMemo } from 'react'
import { useSectionsSummary, useTimetable } from '@edforge/api-client/hooks'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { withDatedTimes } from '../../../lib/teacher-day'
import { teacherToday, type ClassAttendance, type TeacherTodayView } from './model/teacher-today'

const PAUSES = new Set(['lunch', 'recess', 'break', 'assembly'])

export type TeacherToday = { state: 'loading' } | { state: 'failed'; retry: () => void } | { state: 'no-school' } | { state: 'ready'; view: TeacherTodayView }

export function useTeacherToday(schoolId: string, today: string, now: string): TeacherToday {
  const own = useTimetable(schoolId, { mine: true }, today)
  const { data: bellData, isLoading: bellLoading, refetch: refetchBell } = useClassPeriods(schoolId)
  const classes = useSectionsSummary(schoolId, { mine: true, date: today })

  return useMemo<TeacherToday>(() => {
    if (own.state === 'loading' || bellLoading) return { state: 'loading' }
    if (own.state !== 'ready' || !own.data) return { state: 'failed', retry: () => { own.refetch(); void refetchBell() } }
    if (own.data.isSchoolDay === false) return { state: 'no-school' }
    const periods = own.data.periods
    const slots = withDatedTimes(bellData?.items ?? [], periods).map((p) => ({ periodId: p.periodId, name: p.classPeriodName, startTime: p.startTime, endTime: p.endTime, pause: PAUSES.has(p.periodType) }))
    const attendance = new Map<string, ClassAttendance>(
      classes.state === 'ready' && classes.data
        ? classes.data.items.map((c) => {
            const by = c.attendance.byStatus as Record<string, number | undefined>
            return [c.sectionId, { studentCount: c.studentCount, state: c.attendance.state, inCount: c.attendance.state === 'complete' ? (by.present ?? 0) + (by.late ?? 0) : undefined }]
          })
        : [],
    )
    return { state: 'ready', view: teacherToday({ periods, bell: slots, attendance, now }) }
  }, [own, bellLoading, bellData, refetchBell, classes.state, classes.data, now])
}
