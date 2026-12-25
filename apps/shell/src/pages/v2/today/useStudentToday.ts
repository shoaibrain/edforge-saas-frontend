/**
 * The reads behind a student's Today, all of them the student's own: their
 * dated timetable, their classes (for teachers' names), the school's periods
 * their classes' published classwork and
 * their final marks this school year.
 */
import { useMemo } from 'react'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { usePortalTimetable } from '../../../hooks/usePortalTimetable'
import { usePortalStudentGrades } from '../../../hooks/usePortalStudentGrades'
import { useHomeAcademicYear } from '../../../hooks/useHomeData'
import { useStudentClasswork } from '../../../hooks/useStudentClasswork'
import { useStudentSections } from '../../../hooks/useStudentSections'
import { dueDays, latestScores, studentToday, type DueDay, type ScoreRow, type StudentTodayView, type Words } from './model/student-today'

const PAUSES = new Set(['lunch', 'recess', 'break', 'assembly'])

export interface StudentToday {
  day: { state: 'loading' | 'no-school' } | { state: 'failed'; retry: () => void } | { state: 'ready'; view: StudentTodayView }
  due: { state: 'loading' | 'failed' } | { state: 'ready'; days: DueDay[] }
  scores: { state: 'loading' | 'failed' } | { state: 'ready'; rows: ScoreRow[] }
}

function dayIn(value: string, timeZone: string | undefined): string {
  if (value.length === 10) return value
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(new Date(value))
}

export function useStudentToday(schoolId: string, studentId: string, today: string, now: string, words: Words, timeZone?: string, timeless = false): StudentToday {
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

  const due: StudentToday['due'] = sections.isError || work.isError
    ? { state: 'failed' }
    : sections.isLoading || work.isLoading
      ? { state: 'loading' }
      : { state: 'ready', days: dueDays(work.data.flatMap((w) => (w.dueDate ? [{ id: w.id, title: w.title, due: dayIn(w.dueDate, timeZone) }] : [])), today, words) }

  const yearId = useHomeAcademicYear(schoolId).data?.yearId
  const marks = usePortalStudentGrades(studentId, schoolId, { academicYearId: yearId, enabled: !!yearId })
  const scores: StudentToday['scores'] = marks.isError
    ? { state: 'failed' }
    : marks.data
      ? { state: 'ready', rows: latestScores(marks.data.grades, (at) => dayIn(at, timeZone)) }
      : { state: 'loading' }

  return { day, due, scores }
}
