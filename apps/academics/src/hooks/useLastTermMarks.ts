/**
 * The same paper in the exam before this one (AC-10): the last closed or
 * published exam of the year that covered the grade, preferring one of the
 * same kind (terminal after terminal). Its marks for the same course, by
 * enrolment, let the ledger ask "7 or 70?" and draw last term's middle mark.
 * Read only; null while there is no such paper.
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ExamCourseResponseDto, ExamResponseDto, ExamScoreResponseDto } from '@aibrains/shared-types'
import { getExamScores } from '../services/academics.service'
import { readAllPages } from '../lib/exams/paging'
import { previousExam } from '../lib/exams/mark-look'
import { useExamCourses } from './useExamCourses'
import { useYearExams } from './useExams'

export interface LastTermMarks {
  exam: ExamResponseDto
  paper: ExamCourseResponseDto
  byEnrollment: ReadonlyMap<string, ExamScoreResponseDto>
}

export function useLastTermMarks(exam: ExamResponseDto | undefined, courseId: string | undefined, grade: string, enabled: boolean): LastTermMarks | null {
  const schoolId = exam?.schoolId ?? ''
  const year = useYearExams(schoolId, exam?.academicYearId ?? '', enabled && !!exam)
  const prev = useMemo(() => (exam && year.data ? previousExam(year.data.items, exam, grade) : null), [exam, year.data, grade])
  const courses = useExamCourses(prev?.examId ?? '', schoolId, enabled && !!prev)
  const paper = courses.data?.items.find((p) => p.courseId === courseId) ?? null
  const scores = useQuery({
    queryKey: ['exam-scores', prev?.examId, 'paper', paper?.examCourseId, schoolId],
    queryFn: async () => (await readAllPages<ExamScoreResponseDto>((cursor) => getExamScores(prev?.examId as string, { schoolId, examCourseId: paper?.examCourseId, limit: 250, cursor }))).items,
    enabled: enabled && !!prev && !!paper,
    staleTime: 5 * 60 * 1000,
  })
  return useMemo(() => {
    if (!prev || !paper || !scores.data) return null
    const byEnrollment = new Map<string, ExamScoreResponseDto>()
    for (const s of scores.data) if (s.examCourseId === paper.examCourseId && !s.notTaking) byEnrollment.set(s.enrollmentId, s)
    return { exam: prev, paper, byEnrollment }
  }, [prev, paper, scores.data])
}
