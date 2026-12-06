/**
 * The year's exams bucketed once (W2-C2): drafts with no papers, the built
 * exams' draft card counts, and the exams ready to publish. Shared by the
 * Exams list on both layouts and the Academics overview, so the three never
 * count "ready to publish" differently.
 *
 * Reads (S4-05): drafts with no papers come from `papersTotal` on the list
 * (no paper reads). Result cards are read only where their counts are shown
 * (`countCards`), and then only for closed exams with results built: one
 * read each up to 100 cards. A surface that shows no card count passes
 * `countCards: false` and reads none; its ready exams are then uncounted,
 * which `readyToPublish` still counts.
 */
import { useMemo } from 'react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { examBuckets, type DraftCards, type ExamBuckets } from '../lib/exams/buckets'
import { useDraftCardCounts } from './useResultCards'

export interface ExamBucketsResult extends ExamBuckets {
  /** Drafts the list says have no papers (`papersTotal` 0; unknown when absent). */
  draftsWithoutPapers: Set<string>
  draftCards: DraftCards
}

export function useExamBuckets(
  exams: readonly ExamResponseDto[] | null,
  schoolId: string,
  perms: { view: boolean; viewCards: boolean },
  opts: { countCards: boolean },
): ExamBucketsResult {
  const ids = useMemo(() => examBuckets(exams ?? []), [exams])
  const draftsWithoutPapers = useMemo(() => new Set((exams ?? []).filter((e) => e.status === 'draft' && e.papersTotal === 0).map((e) => e.examId)), [exams])
  const draftCards = useDraftCardCounts(opts.countCards ? ids.builtIds : [], schoolId, perms.viewCards)
  const buckets = useMemo(() => examBuckets(exams ?? [], draftCards), [exams, draftCards])
  return { ...buckets, draftsWithoutPapers, draftCards }
}
