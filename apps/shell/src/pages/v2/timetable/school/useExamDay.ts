/** The papers sat on the given days, with the grades that sit them: a paper takes the place of those grades' lessons. */
import { useEffect, useMemo } from 'react'
import { useCourseList, useExamList, useExamPapers } from '@edforge/api-client/hooks'
import type { Sitting } from './model'

export function useExamDays(schoolId: string, dates: readonly string[]): { sittings: Sitting[]; exam: { name: string; first: boolean } | null } {
  const exams = useExamList(schoolId, {})
  const exam = exams.rows.find((e) => e.status !== 'draft' && dates.some((date) => e.startDate <= date && date <= e.endDate))
  const papers = useExamPapers(schoolId, exam?.examId)
  const key = dates.join()
  const sat = useMemo(() => (papers.data?.items ?? []).filter((p) => p.sittingDate && key.includes(p.sittingDate) && p.startTime), [papers.data, key])
  const courses = useCourseList(schoolId, { limit: 200 }, { canRead: sat.length > 0 })
  const { hasMore, loadingMore, moreFailed, loadMore } = courses
  useEffect(() => {
    if (hasMore && !loadingMore && !moreFailed) loadMore()
  }, [hasMore, loadingMore, moreFailed, loadMore])
  const sittings = useMemo(() => {
    const grades = new Map(courses.rows.map((c) => [c.courseId, c.gradeLevels]))
    return sat.map((p) => ({
      date: p.sittingDate!,
      grades: grades.get(p.courseId) ?? [],
      start: p.startTime!.slice(0, 5),
      end: p.endTime?.slice(0, 5) ?? null,
      subject: p.courseName ?? 'Exam',
    }))
  }, [sat, courses.rows])
  return { sittings, exam: exam ? { name: exam.examName, first: dates.includes(exam.startDate) } : null }
}
