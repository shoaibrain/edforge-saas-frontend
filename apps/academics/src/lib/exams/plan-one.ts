/**
 * One exam planned from classes and a start date: the papers follow from the
 * courses those grades take, a subject a day for every grade, on days the
 * school is open.
 */
import type { CourseResponseDto } from '@aibrains/shared-types'
import { examDays } from './dates'
import { eligibleCourses, paperDraftFromCourse, type PaperDraft } from './papers'

export interface Sitting {
  startTime: string
  endTime: string
}

export interface PlannedDay {
  date: string
  subject: string
  /** Course names by grade. */
  byGrade: Map<string, string>
}

export interface OneExamPlan {
  papers: PaperDraft[]
  days: PlannedDay[]
  startDate: string
  endDate: string
}

/** The next `count` days from `from` that are not closed; weekends and holidays are closed days. */
export function openDays(from: string, count: number, closed: (day: string) => boolean): string[] {
  const out: string[] = []
  const end = new Date(`${from}T00:00:00Z`)
  end.setUTCDate(end.getUTCDate() + 120)
  for (const day of examDays(from, end.toISOString().slice(0, 10))) {
    if (out.length === count) break
    if (!closed(day)) out.push(day)
  }
  return out
}

export function planOneExam(o: {
  courses: readonly CourseResponseDto[]
  grades: readonly string[]
  startDate: string
  passPct: number
  closed: (day: string) => boolean
  /** The sitting for a paper of these grades. */
  sitting: (grades: readonly string[]) => Sitting
}): OneExamPlan {
  const eligible = eligibleCourses(o.courses, o.grades, []).filter((e) => e.fit !== 'none')
  const subjectOf = (c: CourseResponseDto) => c.subjectArea ?? c.courseName
  const subjects = [...new Set(eligible.map((e) => subjectOf(e.course)))]
  const dates = o.startDate ? openDays(o.startDate, subjects.length, o.closed) : []
  const days: PlannedDay[] = subjects.map((subject, i) => ({ date: dates[i] ?? '', subject, byGrade: new Map() }))
  const papers = eligible.map((e) => {
    const day = days[subjects.indexOf(subjectOf(e.course))]!
    const grades = (e.course.gradeLevels ?? []).filter((g) => o.grades.includes(g))
    for (const g of grades) day.byGrade.set(g, e.course.courseName)
    return { ...paperDraftFromCourse(e.course, o.passPct), sittingDate: day.date, ...o.sitting(grades) }
  })
  return { papers, days, startDate: dates[0] ?? '', endDate: dates.at(-1) ?? '' }
}
