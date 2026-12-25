/**
 * The class's day and week, from the bell's periods and what its classrooms
 * meet in. Pure: the hook reads, this arranges.
 */

import { minutesOf, periodClockLabel } from '@edforge/date-utils'
import type { ClassPeriod, WeekCourse } from '@edforge/ui'
import { periodsOn } from '../../../lib/teacher-classes'
import type { Meeting } from '../../../lib/teacher-classes'

export interface BellPeriod {
  periodId: string
  classPeriodName: string
  startTime: string
  endTime: string
  isAcademic?: boolean
}

export interface ClassroomRowLike {
  id: string
  subject: string
  teacher: string
  meetings: readonly Meeting[]
  classPeriodId?: string
}

export interface TaughtPeriod {
  periodId: string
  course: string
  teacher?: string
  substitute?: ClassPeriod['substitute']
}

/**
 * The periods the class meets in on any school day, with the breaks between
 * them, each carrying today's course when it has one.
 */
export function classPeriods(bell: readonly BellPeriod[], used: ReadonlySet<string>, today: readonly TaughtPeriod[], language: string): ClassPeriod[] {
  const sorted = [...bell].sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))
  const mine = sorted.filter((p) => used.has(p.periodId))
  if (mine.length === 0) return []
  const from = minutesOf(mine[0].startTime)
  const to = minutesOf(mine[mine.length - 1].startTime)
  const taught = new Map(today.map((p) => [p.periodId, p]))
  return sorted
    .filter((p) => used.has(p.periodId) || (p.isAcademic === false && minutesOf(p.startTime) > from && minutesOf(p.startTime) < to))
    .map((p) => {
      const lesson = taught.get(p.periodId)
      return {
        classPeriodName: p.classPeriodName,
        beginMinutes: minutesOf(p.startTime),
        endMinutes: minutesOf(p.endTime),
        startTimeLabel: periodClockLabel(p.startTime, language),
        ...(lesson && { courseTitle: lesson.course, staffName: lesson.teacher, substitute: lesson.substitute }),
      }
    })
}

/** What each classroom meets in on a weekday, as taught periods. */
export function taughtOn(rows: readonly ClassroomRowLike[], weekday: number): TaughtPeriod[] {
  return rows.flatMap((r) => periodsOn({ meetings: r.meetings, classPeriodId: r.classPeriodId }, weekday).map((periodId) => ({ periodId, course: r.subject, teacher: r.teacher || undefined })))
}

/** Every period any of the class's classrooms meets in during the school week. */
export function periodsUsed(rows: readonly ClassroomRowLike[], schoolDays: readonly number[]): Set<string> {
  return new Set(schoolDays.flatMap((day) => taughtOn(rows, day).map((p) => p.periodId)))
}

/** Whether what is in hand fills every teaching period of every school day, so nothing is left out of a day drawn from it. */
export function wholeWeek(bell: readonly BellPeriod[], rows: readonly ClassroomRowLike[], schoolDays: readonly number[]): boolean {
  const teaching = bell.filter((p) => p.isAcademic !== false)
  return (
    teaching.length > 0 &&
    schoolDays.every((day) => {
      const taught = new Set(taughtOn(rows, day).map((p) => p.periodId))
      return teaching.every((p) => taught.has(p.periodId))
    })
  )
}

/** Each subject with its periods a day across the school week, most first. */
export function weekCourses(rows: readonly ClassroomRowLike[], schoolDays: readonly number[]): WeekCourse[] {
  const courses = new Map<string, WeekCourse>()
  for (const row of rows) {
    if (!row.subject) continue
    const course = courses.get(row.subject) ?? { courseTitle: row.subject, staffName: row.teacher, periodsPerDay: schoolDays.map(() => 0) }
    schoolDays.forEach((day, i) => {
      course.periodsPerDay[i] += periodsOn({ meetings: row.meetings, classPeriodId: row.classPeriodId }, day).length
    })
    courses.set(row.subject, course)
  }
  const total = (c: WeekCourse) => c.periodsPerDay.reduce((a, b) => a + b, 0)
  return [...courses.values()].filter((c) => total(c) > 0).sort((a, b) => total(b) - total(a) || a.courseTitle.localeCompare(b.courseTitle))
}

/** The period in progress and the next one with a course, at `now` minutes after midnight. */
export function nowAndNext(periods: readonly ClassPeriod[], now: number): { current?: ClassPeriod; next?: ClassPeriod } {
  return {
    current: periods.find((p) => p.courseTitle && now >= p.beginMinutes && now < p.endMinutes),
    next: periods.find((p) => p.courseTitle && p.beginMinutes > now),
  }
}
