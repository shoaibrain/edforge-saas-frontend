/**
 * The reads behind a student's Today, all of them the student's own: their
 * dated timetable, their classes (for teachers' names), the school's periods
 * their classes' published classwork, the scores teachers shared (or their
 * final marks, where sharing is off) and the school's days ahead.
 */
import { schoolDayOf } from '@edforge/date-utils'
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getCalendarDates } from '../../../services/calendar.service'
import { usePortalScores } from '../../../hooks/usePortalScores'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { usePortalTimetable } from '../../../hooks/usePortalTimetable'
import { usePortalStudentGrades } from '../../../hooks/usePortalStudentGrades'
import { useHomeAcademicYear } from '../../../hooks/useHomeData'
import { useStudentClasswork } from '../../../hooks/useStudentClasswork'
import { useStudentSections } from '../../../hooks/useStudentSections'
import { ahead, calendarSpan, dueDays, latestScores, studentToday, testScores, type DueDay, type ExamStart, type ScoreRow, type StudentTodayView, type Words } from './model/student-today'

const PAUSES = new Set(['lunch', 'recess', 'break', 'assembly'])

export interface StudentToday {
  day: { state: 'loading' | 'no-school' } | { state: 'failed'; retry: () => void } | { state: 'ready'; view: StudentTodayView }
  due: { state: 'loading' | 'failed' } | { state: 'ready'; days: DueDay[]; exam?: ExamStart; count: number }
  /** `shared`: the rows are test scores teachers shared, not final marks. */
  scores: { state: 'loading' | 'failed' } | { state: 'ready'; rows: ScoreRow[]; shared?: { thisWeek: boolean } }
}

const dayIn = (value: string, timeZone: string | undefined) => schoolDayOf(value, timeZone) ?? ''

export function useStudentToday(schoolId: string, studentId: string, today: string, now: string, words: Words, timeZone?: string, grade?: string, language = 'en', timeless = false): StudentToday {
  const timetable = usePortalTimetable(schoolId, today, today, { enabled: true })
  const sections = useStudentSections(studentId, schoolId)
  const bells = useClassPeriods(schoolId)
  const sectionIds = useMemo(() => (sections.data ?? []).map((s) => s.sectionId), [sections.data])
  const work = useStudentClasswork(sectionIds, schoolId)

  const day = useMemo<StudentToday['day']>(() => {
    if (timetable.isLoading || sections.isLoading || bells.isLoading) return { state: 'loading' }
    if (!timetable.data) return { state: 'failed', retry: () => { void timetable.refetch(); void bells.refetch() } }
    if (timetable.data.nonSchoolDates.includes(today)) return { state: 'no-school' }
    return {
      state: 'ready',
      view: studentToday({
        periods: timetable.data.items.filter((p) => p.date === today && (!p.studentId || p.studentId === studentId)),
        bell: (bells.data?.items ?? []).map((p) => ({ periodId: p.periodId, name: p.classPeriodName, startTime: p.startTime, endTime: p.endTime, pause: PAUSES.has(p.periodType) })),
        teachers: new Map((sections.data ?? []).flatMap((s) => (s.teacherName ? [[s.sectionId, s.teacherName] as const] : []))),
        now,
        timeless,
        words,
      }),
    }
  }, [timetable, sections.isLoading, sections.data, bells, studentId, today, now, timeless, words])

  const [from, to] = calendarSpan(today)
  const calendar = useQuery({
    queryKey: ['calendar-dates', schoolId, from, to],
    queryFn: () => getCalendarDates(schoolId, { startDate: from, endDate: to, limit: 100 }),
    staleTime: 5 * 60_000,
  })

  const due: StudentToday['due'] = sections.isError || work.isError || calendar.isError
    ? { state: 'failed' }
    : sections.isLoading || work.isLoading || calendar.isLoading
      ? { state: 'loading' }
      : {
          state: 'ready',
          days: dueDays(work.data.flatMap((w) => (w.dueDate ? [{ id: w.id, title: w.title, due: dayIn(w.dueDate, timeZone) }] : [])), today, words),
          ...ahead((calendar.data?.items ?? []).map((d) => ({ date: d.date, events: d.calendarEvents ?? [] })), today, now, grade),
        }

  const yearId = useHomeAcademicYear(schoolId).data?.yearId
  const marks = usePortalStudentGrades(studentId, schoolId, { academicYearId: yearId, enabled: !!yearId })
  const { sharing, shared } = usePortalScores(studentId, schoolId, yearId)
  const teachers = new Map((sections.data ?? []).flatMap((s) => (s.teacherName ? [[s.sectionId, s.teacherName] as const] : [])))
  let scores: StudentToday['scores']
  if (sharing) {
    const list = shared.data && testScores(shared.data.items, teachers, today, language, words, (at) => dayIn(at, timeZone))
    scores = shared.isError ? { state: 'failed' } : list ? { state: 'ready', rows: list.rows, shared: { thisWeek: list.thisWeek } } : { state: 'loading' }
  } else {
    scores = marks.isError
      ? { state: 'failed' }
      : marks.data
        ? { state: 'ready', rows: latestScores(marks.data.grades, (at) => dayIn(at, timeZone)) }
        : { state: 'loading' }
  }

  return { day, due, scores }
}
