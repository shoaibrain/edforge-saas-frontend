/**
 * useExamScores — score reads + single/bulk writes for an exam.
 *
 * Backend guards writes to exam.status ∈ {scheduled, in_progress}
 * (`acceptsScoreWrites`). The UI mirrors that guard so operators never see a
 * surprise 409.
 */

import { useCallback, useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { showErrorToast } from '../lib/requestIdToast'
import type {
  BulkExamScoreDto,
  BulkExamScoreResponseDto,
  CreateExamScoreDto,
  ExamScoreResponseDto,
  UpdateExamScoreDto,
} from '@aibrains/shared-types'
import {
  getExamScores,
  createExamScore,
  createBulkExamScores,
  updateExamScore,
  deleteExamScore,
  parseApiError,
  type ExamScoreListResult,
  type ExamScoresFilter,
} from '../services/academics.service'
import { mapLimit, readAllPages } from '../lib/exams/paging'
import {
  chunk,
  chunkSignature,
  correlationIdFor,
  groupScoresByPaper,
  type MarkCreate,
  type MarkDelete,
  type MarkPatch,
} from '../lib/exams/marks'
import { scoreErrorKey, type ScoreErrorCode } from '../lib/exams/score-errors'
import { useAcademicsI18n } from '../lib/i18n'

export const examScoreKeys = {
  all: ['exam-scores'] as const,
  list: (examId: string, filter: ExamScoresFilter) =>
    [...examScoreKeys.all, examId, filter] as const,
  everything: (examId: string, schoolId: string) => [...examScoreKeys.all, examId, 'all', schoolId] as const,
}

export const SCORES_PAGE = 250

/** Every score of the exam, read to the end and grouped by paper (R3). */
export async function fetchAllExamScores(examId: string, schoolId: string) {
  const read = await readAllPages<ExamScoreResponseDto>((cursor) => getExamScores(examId, { schoolId, limit: SCORES_PAGE, cursor }))
  return { items: read.items, complete: read.complete, byPaper: groupScoresByPaper(read.items) }
}

export type AllExamScores = Awaited<ReturnType<typeof fetchAllExamScores>>

/**
 * The exam's scores, read once to the end at 250 a page and shared by the
 * Marks and Overview tabs. A paper-filtered single page can come back empty
 * while marks exist (the filter runs after the page limit), so editing waits
 * for `isComplete`.
 */
export function useExamScoresAll(examId: string, schoolId: string, enabled = true) {
  const query = useQuery<AllExamScores, Error>({
    queryKey: examScoreKeys.everything(examId, schoolId),
    queryFn: () => fetchAllExamScores(examId, schoolId),
    enabled: enabled && !!examId && !!schoolId,
    staleTime: 30 * 1000,
  })
  return { ...query, isComplete: query.isSuccess && query.data.complete }
}

/** The PATCH body for a changed mark: Not taking carries no marks; marks carry the flag only when it is being cleared. */
export function markPatchBody(p: MarkPatch): UpdateExamScoreDto {
  if (p.notTaking === true) return { notTaking: true }
  return {
    ...(p.rawScore !== undefined ? { rawScore: p.rawScore } : {}),
    ...(p.componentScores ? { componentScores: p.componentScores } : {}),
    ...(p.notTaking === false ? { notTaking: false } : {}),
  }
}

export interface SaveMarksInput {
  examCourseId: string
  creates: MarkCreate[]
  patches: MarkPatch[]
  /** Saved marks or Not takings emptied on the sheet (A2). */
  deletes?: MarkDelete[]
}

export interface SaveMarksResult {
  created: number
  patched: number
  cleared: number
  failed: number
  /** A chunk, a patch or a delete threw: the caller re-reads and rebuilds its diff. */
  errored: boolean
  /** The first refusal the sheet explains in words (exam not open, exam locked, parts not adding up). */
  refusal: ScoreErrorCode | null
}

/**
 * Saves a mark sheet: new marks by bulk POST in chunks of ≤ 250, each with a
 * correlationId that stays the same if that exact chunk is sent again; changed
 * single-part marks by PATCH. Never resends after an error: the caller
 * re-reads the scores and rebuilds the diff (R30).
 */
export function useSaveMarks(examId: string, schoolId: string) {
  const queryClient = useQueryClient()
  const { t } = useAcademicsI18n()
  const ids = useRef(new Map<string, string>())
  const [saving, setSaving] = useState(false)

  const save = useCallback(
    async ({ examCourseId, creates, patches, deletes = [] }: SaveMarksInput): Promise<SaveMarksResult> => {
      setSaving(true)
      const result: SaveMarksResult = { created: 0, patched: 0, cleared: 0, failed: 0, errored: false, refusal: null }
      const note = (error: unknown) => {
        result.refusal ??= scoreErrorKey(error)
      }
      try {
        for (const part of chunk(creates)) {
          const signature = chunkSignature(examCourseId, part)
          const correlationId = correlationIdFor(ids.current, signature)
          try {
            const resp = await createBulkExamScores(examId, schoolId, {
              correlationId,
              scores: part.map((c) =>
                c.notTaking
                  ? { examCourseId, enrollmentId: c.enrollmentId, notTaking: true }
                  : { examCourseId, enrollmentId: c.enrollmentId, rawScore: c.rawScore, ...(c.componentScores ? { componentScores: c.componentScores } : {}) },
              ),
            })
            result.created += resp.totalCreated
            result.failed += resp.totalFailed
            if (resp.totalFailed === 0) ids.current.delete(signature)
          } catch (error) {
            result.errored = true
            showErrorToast(parseApiError(error).message, error)
            return result
          }
        }
        const outcomes = await mapLimit(patches, 4, async (p) => {
          try {
            await updateExamScore(examId, schoolId, p.scoreId, markPatchBody(p))
            return true
          } catch (error) {
            note(error)
            return false
          }
        })
        result.patched = outcomes.filter(Boolean).length
        // A2: an emptied mark or Not taking is deleted; a failed one stays on the sheet as typed.
        const clears = await mapLimit(deletes, 4, async (d) => {
          try {
            await deleteExamScore(examId, d.scoreId, schoolId)
            return true
          } catch (error) {
            note(error)
            return false
          }
        })
        result.cleared = clears.filter(Boolean).length
        const writeFailed = outcomes.length - result.patched + (clears.length - result.cleared)
        if (writeFailed > 0) {
          result.failed += writeFailed
          result.errored = true
        }
        const saved = result.created + result.patched + result.cleared
        if (result.failed > 0) toast.error(t('examModule.marks.savePartial', { saved, failed: result.failed }))
        else if (saved > 0) toast.success(t('examModule.marks.saved', { count: saved }))
        return result
      } finally {
        setSaving(false)
        await queryClient.invalidateQueries({ queryKey: [...examScoreKeys.all, examId] })
      }
    },
    [examId, schoolId, queryClient, t],
  )

  return { save, saving }
}

export function useExamScores(
  examId: string,
  filter: ExamScoresFilter,
  enabled = true,
) {
  return useQuery<ExamScoreListResult, Error>({
    queryKey: examScoreKeys.list(examId, filter),
    queryFn: () => getExamScores(examId, filter),
    enabled: enabled && !!examId && !!filter.schoolId,
    staleTime: 30 * 1000,
  })
}

export function useCreateExamScore(examId: string) {
  const queryClient = useQueryClient()
  return useMutation<ExamScoreResponseDto, Error, CreateExamScoreDto>({
    mutationFn: (data) => createExamScore(examId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...examScoreKeys.all, examId] })
    },
    onError: (error) => showErrorToast(parseApiError(error).message, error),
  })
}

export interface UpdateExamScoreVars {
  scoreId: string
  data: UpdateExamScoreDto
}

export function useUpdateExamScore(examId: string, schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<ExamScoreResponseDto, Error, UpdateExamScoreVars>({
    mutationFn: ({ scoreId, data }) => updateExamScore(examId, schoolId, scoreId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...examScoreKeys.all, examId] })
    },
    onError: (error) => showErrorToast(parseApiError(error).message, error),
  })
}

export function useBulkExamScores(examId: string, schoolId: string) {
  const queryClient = useQueryClient()
  const { t } = useAcademicsI18n()
  return useMutation<BulkExamScoreResponseDto, Error, BulkExamScoreDto>({
    mutationFn: (data) => createBulkExamScores(examId, schoolId, data),
    onSuccess: (resp) => {
      queryClient.invalidateQueries({ queryKey: [...examScoreKeys.all, examId] })
      if (resp.alreadyProcessed) {
        toast.success(t('examModule.marks.alreadySaved'))
      } else if (resp.totalFailed > 0) {
        toast.error(t('examModule.marks.savePartial', { saved: resp.totalCreated, failed: resp.totalFailed }))
      } else {
        toast.success(t('examModule.marks.saved', { count: resp.totalCreated }))
      }
    },
    onError: (error) => showErrorToast(parseApiError(error).message, error),
  })
}
