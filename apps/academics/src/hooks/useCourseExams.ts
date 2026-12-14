/**
 * Exams that have a paper for one course (plan §5.4.1, interim until B21
 * adds GET /academics/exams?courseId=): the year's exams (cached from the
 * list) past Draft, and their papers (cached for five minutes).
 */
import { useMemo } from 'react'
import { useYearExams } from './useExams'
import { useExamCoursesFor } from './useExamCourses'

export function useCourseExams(courseId: string, schoolId: string, academicYearId: string | undefined) {
  const year = useYearExams(schoolId, academicYearId ?? '', !!academicYearId)
  const candidates = useMemo(() => (year.data?.items ?? []).filter((e) => e.status !== 'draft'), [year.data])
  const papers = useExamCoursesFor(candidates.map((e) => e.examId), schoolId, candidates.length > 0)
  return useMemo(() => {
    const papersByExam = new Map<string, { examCourseId: string; maxMarks: number }>()
    const exams = candidates.filter((e) => {
      const p = papers.byExam.get(e.examId)?.find((x) => x.courseId === courseId)
      if (p) papersByExam.set(e.examId, { examCourseId: p.examCourseId, maxMarks: p.maxMarks })
      return !!p
    })
    return { exams, papersByExam, isLoading: year.isLoading || papers.isLoading }
  }, [candidates, papers, courseId, year.isLoading])
}
