/**
 * The year's exams bucketed once (W2-C2): drafts with no papers, the built
 * exams' draft card counts, and the exams ready to publish. Shared by the
 * Exams list on both layouts and the Academics overview, so the three never
 * count "ready to publish" differently.
 */
import { useMemo } from 'react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { examBuckets, type DraftCards, type ExamBuckets } from '../lib/exams/buckets'
import { useExamCoursesFor } from './useExamCourses'
import { useDraftCardCounts } from './useResultCards'

export interface ExamBucketsResult extends ExamBuckets {
  /** Drafts whose papers were read and came back empty. */
  draftsWithoutPapers: Set<string>
  draftCards: DraftCards
}

export function useExamBuckets(
  exams: readonly ExamResponseDto[] | null,
  schoolId: string,
  perms: { view: boolean; viewCards: boolean },
): ExamBucketsResult {
  const ids = useMemo(() => examBuckets(exams ?? []), [exams])
  const draftPapers = useExamCoursesFor(ids.draftIds, perms.view)
  const draftsWithoutPapers = useMemo(() => new Set(ids.draftIds.filter((id) => draftPapers.byExam.get(id)?.length === 0)), [ids.draftIds, draftPapers.byExam])
  const draftCards = useDraftCardCounts(ids.builtIds, schoolId, perms.viewCards)
  const buckets = useMemo(() => examBuckets(exams ?? [], draftCards), [exams, draftCards])
  return { ...buckets, draftsWithoutPapers, draftCards }
}
