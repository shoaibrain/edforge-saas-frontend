/**
 * useExamCourses — subjects (exam-courses) attached to an exam.
 *
 * Mutations are only valid while the parent exam is draft/scheduled (backend
 * 409s EXAM_LOCKED otherwise); the UI gates on `acceptsExamCourseMutations`.
 */

import { useQueries, useQuery } from '@tanstack/react-query'
import type {
  UpdateExamCourseDto,
} from '@aibrains/shared-types'
import {
  getExamCourses,
  type ExamCourseListResult,
} from '../services/academics.service'

export const examCourseKeys = {
  all: ['exam-courses'] as const,
  list: (examId: string) => [...examCourseKeys.all, examId] as const,
}

export function useExamCourses(examId: string, schoolId: string, enabled = true) {
  return useQuery<ExamCourseListResult, Error>({
    queryKey: examCourseKeys.list(examId),
    queryFn: () => getExamCourses(examId, schoolId),
    enabled: enabled && !!examId && !!schoolId,
    staleTime: 30 * 1000,
  })
}

/**
 * Papers of several exams (drafts on the list, the year's exams for a course
 * page), cached for five minutes. Callers keep the id list small (drafts
 * only, or exams past Draft). Shared keys with `useExamCourses`, so pages
 * never read the same exam twice.
 */
export function useExamCoursesFor(examIds: readonly string[], schoolId: string, enabled = true) {
  return useQueries({
    queries: examIds.map((examId) => ({
      queryKey: examCourseKeys.list(examId),
      queryFn: () => getExamCourses(examId, schoolId),
      enabled: enabled && !!examId && !!schoolId,
      staleTime: 5 * 60 * 1000,
    })),
    combine: (results) => ({
      byExam: new Map(examIds.map((id, i) => [id, results[i]?.data?.items])),
      isLoading: results.some((r) => r.isLoading),
    }),
  })
}

export interface UpdateExamCourseVars {
  examCourseId: string
  data: UpdateExamCourseDto
}
