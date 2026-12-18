/**
 * "Add N papers from courses" (AC-12): one paper for every course taught in
 * the exam's grades, at 100 marks with the archetype's pass mark, written one
 * by one (`POST /academics/exams/{id}/courses`). The exam and its papers are
 * read again afterwards so the page never shows the old, empty list.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { CourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { createExamCourse } from '../services/academics.service'
import { mapLimit } from '../lib/exams/paging'
import { paperDraftFromCourse, paperTotals } from '../lib/exams/papers'
import { examCourseKeys } from './useExamCourses'
import { examKeys } from './useExams'

export interface AddPapersResult {
  added: number
  failed: number
}

export function useAddPapers(exam: Pick<ExamResponseDto, 'examId' | 'schoolId'>) {
  const queryClient = useQueryClient()
  return useMutation<AddPapersResult, Error, { courses: readonly CourseResponseDto[]; passPct: number }>({
    mutationFn: async ({ courses, passPct }) => {
      const outcomes = await mapLimit(courses, 3, async (course) => {
        const tot = paperTotals(paperDraftFromCourse(course, passPct))
        try {
          await createExamCourse(exam.examId, { schoolId: exam.schoolId, courseId: course.courseId, maxMarks: tot.maxMarks, passingMarks: tot.passingMarks, ...(course.credits !== undefined ? { creditHours: course.credits } : {}) })
          return true
        } catch {
          return false
        }
      })
      const added = outcomes.filter(Boolean).length
      return { added, failed: outcomes.length - added }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: examCourseKeys.list(exam.examId) })
      await queryClient.invalidateQueries({ queryKey: [...examKeys.details(), exam.examId] })
      await queryClient.invalidateQueries({ queryKey: [...examKeys.all, 'year'] })
    },
  })
}
