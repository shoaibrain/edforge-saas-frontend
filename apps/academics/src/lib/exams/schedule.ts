/** The exam's schedule by day: each paper with the grades that sit it, in start-time then grade order. */
import type { ExamCourseResponseDto } from '@aibrains/shared-types'

export interface ScheduledPaper {
  key: string
  name: string
  grades: string[]
  startTime?: string
  endTime?: string
}

export interface ExamDay {
  /** ISO date, or '' for papers with no sitting set. */
  date: string
  papers: ScheduledPaper[]
}

export function examDays(
  papers: readonly ExamCourseResponseDto[],
  courseGrades: ReadonlyMap<string, readonly string[]>,
  examGrades: readonly string[],
  gradeOrder: readonly string[],
): ExamDay[] {
  const rank = (g: string | undefined) => {
    const i = gradeOrder.indexOf(g ?? '')
    return i < 0 ? gradeOrder.length : i
  }
  const byDate = new Map<string, ScheduledPaper[]>()
  for (const p of papers) {
    const grades = (courseGrades.get(p.courseId) ?? [])
      .filter((g) => !examGrades.length || examGrades.includes(g))
      .sort((a, b) => rank(a) - rank(b))
    const date = p.sittingDate ?? ''
    const list = byDate.get(date) ?? []
    list.push({ key: p.examCourseId, name: p.courseName ?? p.courseCode ?? '', grades, startTime: p.startTime, endTime: p.endTime })
    byDate.set(date, list)
  }
  return [...byDate.entries()]
    // Papers with no day go last.
    .sort(([a], [b]) => (a && b ? a.localeCompare(b) : a ? -1 : 1))
    .map(([date, list]) => ({ date, papers: list.sort((a, b) => rank(a.grades[0]) - rank(b.grades[0]) || a.name.localeCompare(b.name)) }))
}
