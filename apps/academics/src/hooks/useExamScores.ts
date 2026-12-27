/**
 * useExamScores — score reads + single/bulk writes for an exam.
 *
 * Backend guards writes to exam.status ∈ {scheduled, in_progress}
 * (`acceptsScoreWrites`). The UI mirrors that guard so operators never see a
 * surprise 409.
 */

import { useCallback, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiDelete } from '../lib/api'
import { showErrorToast } from '../lib/requestIdToast'
import type {
  ExamScoreResponseDto,
  UpdateExamScoreDto,
} from '@aibrains/shared-types'
import {
  getExamScores,
  createBulkExamScores,
  updateExamScore,
  deleteExamScore,
  parseApiError,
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

const SCORES_PAGE = 250

/** Every score of the exam, read to the end and grouped by paper (R3). */
async function fetchAllExamScores(examId: string, schoolId: string) {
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

/** A clear names the version it was read at, so a newer mark is refused. */
async function clearScore(examId: string, scoreId: string, schoolId: string, version: number | undefined) {
  if (version === undefined) return deleteExamScore(examId, scoreId, schoolId)
  await apiDelete<void>(`/academics/exams/${examId}/scores/${scoreId}?schoolId=${encodeURIComponent(schoolId)}&expectedVersion=${version}`)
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
      // The version of each mark as last read: the server refuses a correction or a clear over a newer one.
      const read = queryClient.getQueryData<AllExamScores>(examScoreKeys.everything(examId, schoolId))
      const versions = new Map(read?.items.map((s) => [s.examScoreId, s.version]))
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
            const body = { ...markPatchBody(p), expectedVersion: versions.get(p.scoreId) }
            await updateExamScore(examId, schoolId, p.scoreId, body)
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
            await clearScore(examId, d.scoreId, schoolId, versions.get(d.scoreId))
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

export interface UpdateExamScoreVars {
  scoreId: string
  data: UpdateExamScoreDto
}
