/**
 * The reads behind a teacher's Today: their own timetable for today, the
 * school's bell (with today's own times) and their classes' attendance.
 */
import { useMemo } from 'react'
import { useSectionDay, useSectionRoster, useSectionsSummary, useStudentLeaveQueue, useTimetable } from '@edforge/api-client/hooks'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { withDatedTimes } from '../../../lib/teacher-day'
import { teacherToday, type ClassAttendance, type TeacherTodayView } from './model/teacher-today'
import { yourClass, type YourClassView } from './model/your-class'

const PAUSES = new Set(['lunch', 'recess', 'break', 'assembly'])

export type TeacherToday = { state: 'loading' } | { state: 'failed'; retry: () => void } | { state: 'no-school' } | { state: 'ready'; view: TeacherTodayView; homeroom: { sectionId: string; view: YourClassView } | null }

function hhmm(iso: string, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(new Date(iso))
}

export function useTeacherToday(schoolId: string, today: string, now: string, timeZone?: string): TeacherToday {
  const own = useTimetable(schoolId, { mine: true }, today)
  const { data: bellData, isLoading: bellLoading, refetch: refetchBell } = useClassPeriods(schoolId)
  const classes = useSectionsSummary(schoolId, { mine: true, date: today })
  // The homeroom is the teacher's class with no course: the one that keeps the day's register.
  const home = classes.state === 'ready' ? classes.data?.items.find((c) => !c.courseId) : undefined
  const marks = useSectionDay(schoolId, home?.sectionId, today, { canRead: !!home })
  const roster = useSectionRoster(schoolId, home?.sectionId, { date: today, canRead: !!home })
  const leave = useStudentLeaveQueue(schoolId, { from: today, to: today }, { canRead: !!home })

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
    const view = home?.sectionName && marks.state === 'ready' && roster.state === 'ready' && roster.data
      ? yourClass({
          sectionName: home.sectionName, studentCount: home.studentCount, today,
          roster: roster.data.students, marks: marks.data?.items ?? [],
          leave: leave.state === 'ready' ? leave.data?.items ?? [] : [],
          timeOf: (iso) => hhmm(iso, timeZone),
        })
      : null
    return { state: 'ready', view: teacherToday({ periods, bell: slots, attendance, now }), homeroom: home && view ? { sectionId: home.sectionId, view } : null }
  }, [own, bellLoading, bellData, refetchBell, classes.state, classes.data, home, marks.state, marks.data, roster.state, roster.data, leave.state, leave.data, today, timeZone, now])
}
