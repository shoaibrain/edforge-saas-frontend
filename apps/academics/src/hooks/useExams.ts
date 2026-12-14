/**
 * useExams — exam list/detail/create hooks + lifecycle transitions
 * (school + term scoped).
 *
 * Exams are keyed at the (school, academicYear, term) level, not per-section.
 * Slice 1: list + create. Slice 2: detail + status transitions. Later slices
 * add exam-courses + score entry.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAcadFlag } from '@edforge/abac'
import { readAllPages } from '../lib/exams/paging'
import { useAcademicsI18n } from '../lib/i18n'
import type {
  CreateExamDto,
  UpdateExamDto,
  ExamListResponseDto,
  ExamResponseDto,
  ExamStatus,
} from '@aibrains/shared-types'
import {
  getExams,
  getExam,
  getExamSummary,
  getExamPattern,
  createExam,
  updateExam,
  deleteExam,
  transitionExamStatus,
  parseApiError,
  type ExamListParams,
  type ExamSummary,
} from '../services/academics.service'
import { transitionRefusal } from '../lib/exams/transition-guards'

export const examKeys = {
  all: ['exams'] as const,
  lists: () => [...examKeys.all, 'list'] as const,
  list: (params: ExamListParams) => [...examKeys.lists(), params] as const,
  details: () => [...examKeys.all, 'detail'] as const,
  detail: (examId: string, schoolId: string) => [...examKeys.details(), examId, schoolId] as const,
  pattern: (schoolId: string) => [...examKeys.all, 'pattern', schoolId] as const,
  year: (schoolId: string, academicYearId: string, progress = false) => [...examKeys.all, 'year', schoolId, academicYearId, ...(progress ? ['progress'] : [])] as const,
  summary: (examId: string, schoolId: string) => [...examKeys.all, 'summary', examId, schoolId] as const,
}

/** Pages read for the year's exams before the list says some may be missing. */
export const YEAR_EXAM_PAGES = 10

export interface YearExams {
  items: ExamResponseDto[]
  /** False when the read stopped at the page cap: the list says some exams may be missing. */
  complete: boolean
}

/**
 * Every exam of the year. `academicYearId` is a filter over all the school's
 * exams (applied after the page limit), so pages can be short or empty; the
 * read follows the cursor to the end, capped at 10 pages of 100.
 */
export function useYearExams(schoolId: string, academicYearId: string, enabled = true, opts: { progress?: boolean } = {}) {
  const progressOn = useAcadFlag('acadExamReads')
  const progress = !!opts.progress && progressOn
  return useQuery<YearExams, Error>({
    queryKey: examKeys.year(schoolId, academicYearId, progress),
    queryFn: async () => {
      const read = await readAllPages<ExamResponseDto>((cursor) => getExams({ schoolId, academicYearId, limit: 100, cursor, ...(progress && { progress: true }) }), YEAR_EXAM_PAGES)
      return { items: read.items, complete: read.complete }
    },
    enabled: enabled && !!schoolId && !!academicYearId,
    staleTime: 60 * 1000,
  })
}

/** What is entered and left for one exam (a teacher sees their own sections only). Off without acadExamReads. */
export function useExamSummary(examId: string, schoolId: string, enabled = true) {
  const on = useAcadFlag('acadExamReads')
  return useQuery<ExamSummary, Error>({
    queryKey: examKeys.summary(examId, schoolId),
    queryFn: () => getExamSummary(examId, schoolId),
    enabled: on && enabled && !!examId && !!schoolId,
    staleTime: 30 * 1000,
  })
}

/**
 * List exams for a school, optionally scoped to an academic year / term.
 */
export function useExams(params: ExamListParams, enabled = true) {
  return useQuery<ExamListResponseDto, Error>({
    queryKey: examKeys.list(params),
    queryFn: () => getExams(params),
    enabled: enabled && !!params.schoolId,
    staleTime: 60 * 1000,
  })
}

/**
 * Load a single exam (detail route).
 */
export function useExam(examId: string, schoolId: string, enabled = true) {
  return useQuery<ExamResponseDto, Error>({
    queryKey: examKeys.detail(examId, schoolId),
    queryFn: () => getExam(examId, schoolId),
    enabled: enabled && !!examId && !!schoolId,
    staleTime: 30 * 1000,
    // P1c — while result generation is in flight (just-closed exam), poll so the
    // status flips pending→generated/failed without a manual refresh. No-op for
    // any other state (and other callers), so polling stops as soon as it resolves.
    refetchInterval: (query) =>
      query.state.data?.resultGenerationStatus === 'pending' ? 5000 : false,
  })
}

/**
 * The tenant archetype's allowed exam types (drives the examType dropdown).
 */
export function useExamPattern(schoolId: string, enabled = true) {
  return useQuery<{ archetype: string | null; examPattern: string[] }, Error>({
    queryKey: examKeys.pattern(schoolId),
    queryFn: () => getExamPattern(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

export function useCreateExam(opts: { quiet?: boolean } = {}) {
  const queryClient = useQueryClient()
  const { t } = useAcademicsI18n()
  return useMutation<ExamResponseDto, Error, CreateExamDto>({
    mutationFn: (data) => createExam(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: examKeys.lists() })
      queryClient.invalidateQueries({ queryKey: [...examKeys.all, 'year'] })
      if (!opts.quiet) toast.success(t('examModule.toasts.created'))
    },
    onError: (error) => {
      toast.error(parseApiError(error).message)
    },
  })
}

export interface UpdateExamVars {
  examId: string
  schoolId: string
  data: UpdateExamDto
}

export function useUpdateExam(opts: { quiet?: boolean } = {}) {
  const queryClient = useQueryClient()
  const { t } = useAcademicsI18n()
  return useMutation<ExamResponseDto, Error, UpdateExamVars>({
    mutationFn: ({ examId, schoolId, data }) => updateExam(examId, schoolId, data),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: [...examKeys.details(), updated.examId] })
      queryClient.invalidateQueries({ queryKey: examKeys.lists() })
      queryClient.invalidateQueries({ queryKey: [...examKeys.all, 'year'] })
      if (!opts.quiet) toast.success(t('examModule.toasts.updated'))
    },
    onError: (error) => {
      toast.error(parseApiError(error).message)
    },
  })
}

export interface TransitionExamStatusVars {
  examId: string
  schoolId: string
  targetStatus: ExamStatus
  notes?: string
  /** EXM-1: why an exam closes before its last day (10–500 characters). */
  overrideReason?: string
}

export function useTransitionExamStatus(opts: { quiet?: boolean } = {}) {
  const queryClient = useQueryClient()
  const { t } = useAcademicsI18n()
  return useMutation<ExamResponseDto, Error, TransitionExamStatusVars>({
    mutationFn: ({ examId, schoolId, targetStatus, notes, overrideReason }) =>
      transitionExamStatus(examId, schoolId, targetStatus, notes, { overrideReason }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: [...examKeys.details(), updated.examId] })
      queryClient.invalidateQueries({ queryKey: examKeys.lists() })
      queryClient.invalidateQueries({ queryKey: [...examKeys.all, 'year'] })
      if (!opts.quiet) toast.success(t('examModule.toasts.moved', { status: t(`examModule.status.${updated.status}`) }))
    },
    onError: (error) => {
      // A guard the caller answers in place (the early-close reason) is not a failure toast.
      if (transitionRefusal(error)) return
      toast.error(parseApiError(error).message)
    },
  })
}

export function useDeleteExam() {
  const queryClient = useQueryClient()
  const { t } = useAcademicsI18n()
  return useMutation<void, Error, { examId: string; schoolId: string }>({
    mutationFn: ({ examId, schoolId }) => deleteExam(examId, schoolId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: examKeys.all })
      toast.success(t('examModule.toasts.deleted'))
    },
    onError: (error) => {
      toast.error(parseApiError(error).message)
    },
  })
}
