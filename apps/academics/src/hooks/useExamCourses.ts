/**
 * useExamCourses — subjects (exam-courses) attached to an exam.
 *
 * Mutations are only valid while the parent exam is draft/scheduled (backend
 * 409s EXAM_LOCKED otherwise); the UI gates on `acceptsExamCourseMutations`.
 */

import { useQueries, useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { readDomainCode } from '@edforge/api-client/errors'
import { useAcademicsI18n } from '../lib/i18n'
import type {
  CreateExamCourseDto,
  ExamCourseResponseDto,
  UpdateExamCourseDto,
} from '@aibrains/shared-types'
import {
  getExamCourses,
  createExamCourse,
  updateExamCourse,
  deleteExamCourse,
  parseApiError,
  type ExamCourseListResult,
} from '../services/academics.service'

function paperRefusalText(error: unknown, t: (key: string) => string): string {
  return readDomainCode(error) === 'PAPER_SITTING_INVALID' ? t('examModule.errors.PAPER_SITTING_INVALID') : parseApiError(error).message
}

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

export function useCreateExamCourse(examId: string, opts: { quiet?: boolean } = {}) {
  const queryClient = useQueryClient()
  const { t } = useAcademicsI18n()
  return useMutation<ExamCourseResponseDto, Error, CreateExamCourseDto>({
    mutationFn: (data) => createExamCourse(examId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: examCourseKeys.list(examId) })
      if (!opts.quiet) toast.success(t('examModule.toasts.paperAdded'))
    },
    onError: (error) => toast.error(paperRefusalText(error, t)),
  })
}

export interface UpdateExamCourseVars {
  examCourseId: string
  data: UpdateExamCourseDto
}

export function useUpdateExamCourse(examId: string, opts: { quiet?: boolean } = {}) {
  const queryClient = useQueryClient()
  const { t } = useAcademicsI18n()
  return useMutation<ExamCourseResponseDto, Error, UpdateExamCourseVars>({
    mutationFn: ({ examCourseId, data }) => updateExamCourse(examId, examCourseId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: examCourseKeys.list(examId) })
      if (!opts.quiet) toast.success(t('examModule.toasts.paperUpdated'))
    },
    onError: (error) => toast.error(paperRefusalText(error, t)),
  })
}

export function useDeleteExamCourse(examId: string, opts: { quiet?: boolean } = {}) {
  const queryClient = useQueryClient()
  const { t } = useAcademicsI18n()
  return useMutation<void, Error, string>({
    mutationFn: (examCourseId) => deleteExamCourse(examId, examCourseId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: examCourseKeys.list(examId) })
      if (!opts.quiet) toast.success(t('examModule.toasts.paperRemoved'))
    },
    onError: (error) => toast.error(paperRefusalText(error, t)),
  })
}
