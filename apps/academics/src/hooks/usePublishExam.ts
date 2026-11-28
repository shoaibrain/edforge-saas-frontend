/**
 * Interim exam publish (plan §5.3.6, until B3): cards first, the exam last.
 * Reads every card (no status filter: status is filtered after the page
 * limit, R3), re-reads each draft just before publishing it so a remark saved
 * a moment ago is not overwritten (R31), publishes four at a time (a 409 on an
 * already-published card counts as done), and only when every card is
 * published moves the exam to Published. Any failure stops and reports how
 * many families can already see their cards; running again skips published
 * cards. Never for a Final: publishing a Final card enrols the student in
 * next year, so a half-run loop would promote half a class (B3, D15).
 */
import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import { getResultCard, getResultCards, publishResultCard, transitionExamStatus } from '../services/academics.service'
import { mapLimit, readAllPages } from '../lib/exams/paging'
import { examKeys } from './useExams'
import { resultCardKeys } from './useResultCards'

export interface PublishState {
  running: boolean
  done: number
  total: number
  /** Set when a run stopped part-way. */
  failed: boolean
  finished: boolean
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
  publishExam: (examId: string, schoolId: string) => Promise<unknown>
}

export const defaultPublishDeps: PublishDeps = {
  readCards: async (examId, schoolId) => (await readAllPages<ResultCardResponseDto>((cursor) => getResultCards({ examId, schoolId, limit: 100, cursor }), 100)).items,
  readCard: (card) => getResultCard(card.cardId, card.enrollmentId),
  publishCard: (card) => publishResultCard(card.cardId, card.enrollmentId),
  publishExam: (examId, schoolId) => transitionExamStatus(examId, schoolId, 'published'),
}

/** The loop itself, testable without React. Returns whether the exam ended Published. */
export async function runPublish(exam: ExamResponseDto, deps: PublishDeps, onProgress: (done: number, total: number) => void): Promise<{ ok: boolean; done: number; total: number }> {
  if (publishRefusal(exam)) return { ok: false, done: 0, total: 0 }
  const cards = await deps.readCards(exam.examId, exam.schoolId)
  const total = cards.length
  let done = cards.filter((c) => c.status === 'published').length
  onProgress(done, total)
  let failed = false
  await mapLimit(
    cards.filter((c) => c.status !== 'published'),
    4,
    async (card) => {
      if (failed) return
      try {
        const fresh = await deps.readCard(card)
        if (fresh.status !== 'published') await deps.publishCard(fresh)
        done++
      } catch (error) {
        if (readApiError(error).status === 409) done++
        else failed = true
      }
      onProgress(done, total)
    },
  )
  if (failed || done < total) return { ok: false, done, total }
  await deps.publishExam(exam.examId, exam.schoolId)
  return { ok: true, done, total }
}

export function usePublishExam(exam: ExamResponseDto | undefined, deps: PublishDeps = defaultPublishDeps) {
  const queryClient = useQueryClient()
  const [state, setState] = useState<PublishState>({ running: false, done: 0, total: 0, failed: false, finished: false })
  const run = useCallback(async () => {
    if (!exam) return false
    setState((s) => ({ ...s, running: true, failed: false }))
    try {
      const r = await runPublish(exam, deps, (done, total) => setState((s) => ({ ...s, done, total })))
      setState({ running: false, done: r.done, total: r.total, failed: !r.ok, finished: r.ok })
      return r.ok
    } catch {
      setState((s) => ({ ...s, running: false, failed: true }))
      return false
    } finally {
      await queryClient.invalidateQueries({ queryKey: examKeys.all })
      await queryClient.invalidateQueries({ queryKey: resultCardKeys.all })
    }
  }, [exam, deps, queryClient])
  const reset = useCallback(() => setState({ running: false, done: 0, total: 0, failed: false, finished: false }), [])
  return { ...state, run, reset }
}
