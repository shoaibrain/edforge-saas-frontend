/**
 * The reads behind a teacher's Today: their own timetable for today, the
 * school's bell (with today's own times) and their classes' attendance.
 */
import { useMemo } from 'react'
import { useLessonsOn, useSchoolDay, useSectionDay, useSectionRoster, useSectionsSummary, useStudentLeaveQueue, useTimetable } from '@edforge/api-client/hooks'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { withDatedTimes } from '../../../lib/teacher-day'
import { useHomeAcademicYear } from '../../../hooks/useHomeData'
import { endedOpen, periodAt, shownSections, teacherToday, type ClassAttendance, type TeacherTodayView } from './model/teacher-today'
import { yourClass, type YourClassView } from './model/your-class'

const PAUSES = new Set(['lunch', 'recess', 'break', 'assembly'])

/** What "Coming up" needs from the day: the grades taught, the homeroom and the bell. */
export interface TeacherContext {
  grades: ReadonlySet<string>
  homeroom?: { name: string; studentCount: number; studentIds: readonly string[] }
  periodAt: (hhmm: string) => string | undefined
}

/** The homeroom and what "Coming up" needs don't come from the timetable, so they stand when it fails. */
interface Around {
  homeroom: { sectionId: string; view: YourClassView } | null
  context: TeacherContext
  /** Their homeroom, also when there is nothing to draw of it. */
  ownClass?: { sectionId: string; name: string }
  /** The class's leave requests didn't come: reads them again. */
  leaveUnread?: () => void
  /** The class's marks or roster didn't come: reads them again. */
  classFailed?: () => void
}

export type TeacherToday = { state: 'loading' } | { state: 'no-school'; noClasses: boolean; homeroom: { sectionId: string; name: string } | null; context: TeacherContext } | ({ state: 'failed'; retry: () => void } & Around) | ({ state: 'ready'; view: TeacherTodayView; noClasses: boolean; unchecked?: () => void; attendanceFailed?: () => void } & Around)

function hhmm(iso: string, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(new Date(iso))
}

export function useTeacherToday(schoolId: string, today: string, now: string, timeZone?: string, timeless = false): TeacherToday {
  const own = useTimetable(schoolId, { mine: true }, today)
  const { data: bellData, isLoading: bellLoading, refetch: refetchBell } = useClassPeriods(schoolId)
  const classes = useSectionsSummary(schoolId, { mine: true, date: today })
  // The homeroom is the teacher's class with no course: the one that keeps the day's register.
  const home = classes.state === 'ready' ? classes.data?.items.find((c) => !c.courseId) : undefined
  const marks = useSectionDay(schoolId, home?.sectionId, today, { canRead: !!home })
  const roster = useSectionRoster(schoolId, home?.sectionId, { date: today, canRead: !!home })
  const leave = useStudentLeaveQueue(schoolId, { from: today, to: today }, { canRead: !!home })
  // "Your day" lists three classes at most, so three fixed reads; an empty id reads nothing.
  const [s0 = '', s1 = '', s2 = ''] = own.state === 'ready' && own.data ? shownSections(own.data.periods, now) : []
  const l0 = useLessonsOn(schoolId, s0, today), l1 = useLessonsOn(schoolId, s1, today), l2 = useLessonsOn(schoolId, s2, today)
  const lessons = useMemo(() => {
    const m = new Map<string, string>()
    for (const [id, read] of [[s0, l0], [s1, l1], [s2, l2]] as const) {
      const title = read.state === 'ready' ? read.data?.[0]?.title : undefined
      if (id && title) m.set(id, title)
    }
    return m
  }, [s0, s1, s2, l0, l1, l2])

  const attendance = useMemo(() => new Map<string, ClassAttendance>(
      classes.state === 'ready' && classes.data
        ? classes.data.items.map((c) => {
            const by = c.attendance.byStatus as Record<string, number | undefined>
            return [c.sectionId, { studentCount: c.studentCount, state: c.attendance.state, inCount: c.attendance.state === 'complete' ? (c.attendance.recordedCount ?? c.studentCount) - (by.absent ?? 0) - (by.excused ?? 0) : undefined }]
          })
        : [],
  ), [classes.state, classes.data])
  // Which classes take attendance is asked only once one of theirs has ended with none.
  const open = own.state === 'ready' && !!own.data && !timeless && endedOpen(own.data.periods, attendance, now)
  const year = useHomeAcademicYear(schoolId)
  const register = useSchoolDay(schoolId, year.data?.yearId, today, { canRead: open && !!year.data?.yearId })
  const expectedLoading = open && (year.isLoading || (!!year.data?.yearId && register.state === 'loading'))
  // Unread, every unmarked class is listed, some of which may keep no register: said beside them.
  const registerFailed = open && (year.isError || register.state === 'failed')
  const { refetch: refetchYear } = year
  const { refetch: refetchRegister } = register
  const expected = useMemo(() => {
    const sections = register.state === 'ready' ? register.data?.sectionCompletion?.sections : undefined
    return sections && new Map(sections.map((x) => [x.sectionId, x.expected ?? x.keepsDailyRegister]))
  }, [register.state, register.data])

  const lost = (r: { state: string; error?: unknown }) => r.state === 'failed' || r.state === 'missing' || (r.state === 'refused' && !!r.error)
  const leaveLost = !!home && (lost(leave) || (leave.state === 'ready' && !!leave.data?.partial))
  const classLost = !!home && (lost(marks) || lost(roster))
  const { refetch: refetchLeave } = leave
  const { refetch: refetchMarks } = marks
  const { refetch: refetchRoster } = roster
  const attendanceLost = classes.state === 'failed' || classes.state === 'missing' || (classes.state === 'refused' && !!classes.error)
  const { refetch: refetchClasses } = classes

  return useMemo<TeacherToday>(() => {
    if (own.state === 'loading' || bellLoading) return { state: 'loading' }
    const timetable = own.state === 'ready' ? own.data : undefined
    // A teacher nobody has given a class yet: said on the page, which would otherwise be blank.
    const teachesNone = classes.state === 'ready' && classes.data?.items.length === 0
    const periods = timetable?.periods ?? []
    const slots = withDatedTimes(bellData?.items ?? [], periods).map((p) => ({ periodId: p.periodId, name: p.classPeriodName, startTime: p.startTime, endTime: p.endTime, pause: PAUSES.has(p.periodType) }))
    const context: TeacherContext = {
      grades: new Set(classes.state === 'ready' ? (classes.data?.items ?? []).flatMap((c) => (c.gradeLevel ? [c.gradeLevel] : [])) : []),
      homeroom: home?.sectionName && roster.state === 'ready' && roster.data
        ? { name: home.sectionName, studentCount: home.studentCount, studentIds: roster.data.students.map((st) => st.studentId) }
        : undefined,
      periodAt: (at) => periodAt(slots, at),
    }
    if (timetable?.isSchoolDay === false) return { state: 'no-school', noClasses: teachesNone, homeroom: home?.sectionName ? { sectionId: home.sectionId, name: home.sectionName } : null, context }
    const view = home?.sectionName && marks.state === 'ready' && roster.state === 'ready' && roster.data
      ? yourClass({
          sectionName: home.sectionName, studentCount: home.studentCount, today,
          roster: roster.data.students, marks: marks.data?.items ?? [],
          leave: leave.state === 'ready' ? leave.data?.items : undefined,
          timeOf: (iso) => hhmm(iso, timeZone),
        })
      : null
    const around = {
      homeroom: home && view ? { sectionId: home.sectionId, view } : null, context,
      ownClass: home?.sectionName ? { sectionId: home.sectionId, name: home.sectionName } : undefined,
      leaveUnread: leaveLost ? () => { refetchLeave() } : undefined,
      classFailed: classLost ? () => { refetchMarks(); refetchRoster() } : undefined,
    }
    if (!timetable) return { state: 'failed', retry: () => { own.refetch(); void refetchBell() }, ...around }
    const unchecked = registerFailed ? () => { void refetchYear(); refetchRegister() } : undefined
    const attendanceFailed = attendanceLost ? () => { refetchClasses() } : undefined
    return { state: 'ready', attendanceFailed, unchecked, noClasses: teachesNone && periods.length === 0, view: teacherToday({ periods, bell: slots, attendance, now, lessons, coverUnavailable: timetable.coverUnavailable, timeless, expected, expectedLoading }), ...around }
  }, [own, bellLoading, bellData, refetchBell, classes.state, classes.data, home, marks.state, marks.data, roster.state, roster.data, leave.state, leave.data, today, timeZone, now, lessons, timeless, attendance, expected, expectedLoading, registerFailed, refetchYear, refetchRegister, attendanceLost, refetchClasses, leaveLost, classLost, refetchLeave, refetchMarks, refetchRoster])
}
