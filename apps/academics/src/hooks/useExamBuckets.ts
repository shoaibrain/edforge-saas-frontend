/**
 * The year's exams bucketed once (W2-C2): drafts with no papers, the built
 * exams' draft card counts, and the exams ready to publish. Shared by the
 * Exams list on both layouts and the Academics overview, so the three never
 * count "ready to publish" differently.
 *
 * Reads none of its own (S4-05, #976 QA P1-1): drafts with no papers come
 * from `papersTotal` on the list, and draft card counts from
 * `resultCardsDraftCount` on the list. An exam the list gives no count for is
 * uncounted, which `readyToPublish` still counts. A role that cannot see
 * result cards gets no counts.
 */
import { useMemo } from 'react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { examBuckets, listedDraftCards, type DraftCards, type ExamBuckets } from '../lib/exams/buckets'

export interface ExamBucketsResult extends ExamBuckets {
  /** Drafts the list says have no papers (`papersTotal` 0; unknown when absent). */
  draftsWithoutPapers: Set<string>
  draftCards: DraftCards
}

const NONE: DraftCards = new Map()

export function useExamBuckets(exams: readonly ExamResponseDto[] | null, perms: { viewCards: boolean }): ExamBucketsResult {
  const draftsWithoutPapers = useMemo(() => new Set((exams ?? []).filter((e) => e.status === 'draft' && e.papersTotal === 0).map((e) => e.examId)), [exams])
  const draftCards = useMemo(() => (perms.viewCards ? listedDraftCards(exams ?? []) : NONE), [exams, perms.viewCards])
  const buckets = useMemo(() => examBuckets(exams ?? [], draftCards), [exams, draftCards])
  return { ...buckets, draftsWithoutPapers, draftCards }
}
