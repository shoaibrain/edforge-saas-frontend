/**
 * Interim exam publish (plan §5.3.6, until B3): cards first, the exam last.
 * Reads every card (no status filter: status is filtered after the page
 * limit, R3), re-reads each draft just before publishing it so a remark saved
 * a moment ago is not overwritten (R31), publishes four at a time (a 409 counts
 * as done only when the card reads back published), and only when every card is
 * published moves the exam to Published. Any failure stops and reports how
 * many families can already see their cards; running again skips published
 * cards. Never for a Final: publishing a Final card enrols the student in
 * next year, so a half-run loop would promote half a class (B3, D15).
 *
 * EXM-2: before any card is published, cards missing the class teacher's
 * remark or conduct are counted; if there are any the run stops and returns
 * the count so the caller can ask "Publish anyway?" (published cards can't
 * change). The server's own 409 EXAM_PUBLISH_INCOMPLETE_REMARKS on the exam
 * step is read the same way. Running again with `acknowledgeIncompleteRemarks`
 * publishes and sends the acknowledgement.
 */
import { useCallback, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import { useAcadFlag } from '@edforge/abac'
import { getResultCard, getResultCards, publishExamResultCards, publishResultCard, transitionExamStatus, type PublishResultCardsResult } from '../services/academics.service'
import { mapLimit, readAllPages } from '../lib/exams/paging'
import { missingRemarks, transitionRefusal } from '../lib/exams/transition-guards'
import { examKeys } from './useExams'
import { resultCardKeys } from './useResultCards'

export interface PublishState {
  running: boolean
  done: number
  total: number
  /** Set when a run stopped part-way. */
  failed: boolean
  finished: boolean
  /** EXM-2: cards with no remark or conduct, when the run stopped to ask. */
  missingRemarks: number | null
  /** #1870: marks still missing on publish, when the run stopped to ask. */
  missingMarks: number | null
}

export interface PublishOptions {
  acknowledgeIncompleteRemarks?: boolean
  acknowledgeMissingMarks?: boolean
}

export interface PublishResult {
  ok: boolean
  done: number
  total: number
  /** Set when the run stopped before publishing to ask about cards missing a remark or conduct. */
  missingRemarks?: number
  /** #1870: set when the run stopped to ask about missing marks. */
  missingMarks?: number
}

export type PublishRefusal = 'final' | 'notReady'

export function publishRefusal(exam: Pick<ExamResponseDto, 'status' | 'resultGenerationStatus' | 'examType'>): PublishRefusal | null {
  if (exam.examType === 'final') return 'final'
  if (exam.status !== 'closed' || exam.resultGenerationStatus !== 'generated') return 'notReady'
  return null
}

export interface PublishDeps {
  readCards: (examId: string, schoolId: string) => Promise<ResultCardResponseDto[]>
  readCard: (card: ResultCardResponseDto) => Promise<ResultCardResponseDto>
  publishCard: (card: ResultCardResponseDto) => Promise<unknown>
  publishExam: (examId: string, schoolId: string, opts?: PublishOptions) => Promise<unknown>
  /** One server call for every draft card (edforge#1770); set only behind acadExamBulkPublish. */
  bulkPublish?: (examId: string, schoolId: string) => Promise<PublishResultCardsResult>
}

const defaultPublishDeps: PublishDeps = {
  readCards: async (examId, schoolId) => (await readAllPages<ResultCardResponseDto>((cursor) => getResultCards({ examId, schoolId, limit: 100, cursor }), 100)).items,
  readCard: (card) => getResultCard(card.cardId, card.enrollmentId, card.schoolId),
  publishCard: (card) => publishResultCard(card.cardId, card.enrollmentId, card.schoolId),
  publishExam: (examId, schoolId, opts) =>
    transitionExamStatus(examId, schoolId, 'published', undefined, {
      acknowledgeIncompleteRemarks: opts?.acknowledgeIncompleteRemarks,
      acknowledgeMissingMarks: opts?.acknowledgeMissingMarks,
    }),
}

/** The loop itself, testable without React. Returns whether the exam ended Published. */
export async function runPublish(exam: ExamResponseDto, deps: PublishDeps, onProgress: (done: number, total: number) => void, opts: PublishOptions = {}): Promise<PublishResult> {
  if (publishRefusal(exam)) return { ok: false, done: 0, total: 0 }
  const cards = await deps.readCards(exam.examId, exam.schoolId)
  const total = cards.length
  let done = cards.filter((c) => c.status === 'published').length
  if (!opts.acknowledgeIncompleteRemarks) {
    const missing = missingRemarks(cards)
    if (missing > 0) return { ok: false, done, total, missingRemarks: missing }
  }
  onProgress(done, total)
  let failed = false
  let oneByOne = !deps.bulkPublish
  if (deps.bulkPublish) {
    try {
      const res = await deps.bulkPublish(exam.examId, exam.schoolId)
      done = total - res.failed.length
      onProgress(done, total)
      failed = res.failed.length > 0
    } catch {
      // A big exam can outlast the request limit with some cards already published: go card by card,
      // which skips those and counts what families can really see.
      oneByOne = true
    }
  }
  await mapLimit(
    oneByOne ? cards.filter((c) => c.status !== 'published') : [],
    4,
    async (card) => {
      if (failed) return
      try {
        const fresh = await deps.readCard(card)
        if (fresh.status !== 'published') await deps.publishCard(fresh)
        done++
      } catch (error) {
        // A 409 also answers a save made since the card was re-read; only a card that reads back published counts.
        if (readApiError(error).status === 409 && (await deps.readCard(card).then((now) => now.status === 'published', () => false))) done++
        else failed = true
      }
      onProgress(done, total)
    },
  )
  if (failed || done < total) return { ok: false, done, total }
  try {
    await deps.publishExam(exam.examId, exam.schoolId, {
      ...(opts.acknowledgeIncompleteRemarks ? { acknowledgeIncompleteRemarks: true } : {}),
      ...(opts.acknowledgeMissingMarks ? { acknowledgeMissingMarks: true } : {}),
    })
  } catch (error) {
    const refusal = transitionRefusal(error)
    if (refusal?.kind === 'incompleteRemarks' && !opts.acknowledgeIncompleteRemarks) return { ok: false, done, total, missingRemarks: refusal.missing ?? missingRemarks(cards) }
    if (refusal?.kind === 'missingMarks' && !opts.acknowledgeMissingMarks) return { ok: false, done, total, missingMarks: refusal.marksLeft ?? 0 }
    throw error
  }
  return { ok: true, done, total }
}

const IDLE: PublishState = { running: false, done: 0, total: 0, failed: false, finished: false, missingRemarks: null, missingMarks: null }

export function usePublishExam(exam: ExamResponseDto | undefined, injected?: PublishDeps) {
  const bulk = useAcadFlag('acadExamBulkPublish')
  const deps = useMemo<PublishDeps>(() => injected ?? (bulk ? { ...defaultPublishDeps, bulkPublish: (examId, schoolId) => publishExamResultCards(schoolId, examId) } : defaultPublishDeps), [injected, bulk])
  const queryClient = useQueryClient()
  const [state, setState] = useState<PublishState>(IDLE)
  const run = useCallback(async (opts: PublishOptions = {}): Promise<PublishResult> => {
    if (!exam) return { ok: false, done: 0, total: 0 }
    setState((s) => ({ ...s, running: true, failed: false, missingRemarks: null, missingMarks: null }))
    let result: PublishResult = { ok: false, done: 0, total: 0 }
    let outcome: Partial<PublishState> = { failed: true }
    try {
      result = await runPublish(exam, deps, (done, total) => setState((s) => ({ ...s, done, total })), opts)
      const askingRemarks = result.missingRemarks !== undefined
      const askingMarks = result.missingMarks !== undefined
      outcome = {
        done: result.done,
        total: result.total,
        failed: !result.ok && !askingRemarks && !askingMarks,
        finished: result.ok,
        missingRemarks: askingRemarks ? (result.missingRemarks ?? 0) : null,
        missingMarks: askingMarks ? (result.missingMarks ?? 0) : null,
      }
    } catch {
      // The sheet shows how far the run got.
    }
    // Stay busy until the page shows the new state, so Publish can't be pressed again.
    await queryClient.invalidateQueries({ queryKey: examKeys.all })
    await queryClient.invalidateQueries({ queryKey: resultCardKeys.all })
    setState((s) => ({ ...s, ...outcome, running: false }))
    return result
  }, [exam, deps, queryClient])
  const reset = useCallback(() => setState(IDLE), [])
  return { ...state, run, reset }
}
