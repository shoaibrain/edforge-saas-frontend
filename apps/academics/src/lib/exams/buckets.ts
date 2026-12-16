/**
 * One exam bucketing for the Exams list (desktop and phone) and the
 * Academics overview (W2-C2, L-23). "Ready to publish" counts exams: closed,
 * results built, and draft cards still to publish (or not yet counted). The
 * cards are named apart, and only once every ready exam's cards are counted:
 * "2 exams ready to publish · 51 result cards", never one word for both.
 */
import type { ExamResponseDto } from '@aibrains/shared-types'
import { examReadyToPublish, examResultsBuilt } from '@edforge/types'

export interface DraftCardCount {
  drafts: number
  capped: boolean
}

export type DraftCards = ReadonlyMap<string, DraftCardCount | undefined>

type ExamLike = Pick<ExamResponseDto, 'examId' | 'status' | 'resultGenerationStatus'>

/**
 * Draft-card counts from the exam list itself (#976 QA P1-1): `GET
 * /academics/exams` items carry `resultCardsDraftCount` for exams with results
 * built, so no exam needs a result-cards read to be counted. An item without
 * the field (an older server, or a count the server could not read) stays
 * uncounted: never 0, and never a read per exam.
 */
export function listedDraftCards(exams: readonly Pick<ExamResponseDto, 'examId' | 'status' | 'resultGenerationStatus' | 'resultCardsDraftCount'>[]): DraftCards {
  const out = new Map<string, DraftCardCount | undefined>()
  for (const e of exams) {
    if (resultsBuilt(e) && typeof e.resultCardsDraftCount === 'number') out.set(e.examId, { drafts: e.resultCardsDraftCount, capped: false })
  }
  return out
}

/** Closed with its results built: the exams whose draft cards are worth counting. */
export function resultsBuilt(exam: Pick<ExamResponseDto, 'status' | 'resultGenerationStatus'>): boolean {
  return examResultsBuilt(exam)
}

/** Ready to publish: results built and draft cards left (an uncounted exam still counts). */
export function readyToPublish(exam: ExamLike, draftCards: DraftCards): boolean {
  return examReadyToPublish(exam, draftCards.get(exam.examId)?.drafts)
}

export interface ExamBuckets {
  /** Drafts, whose papers are read to find the empty ones. */
  draftIds: string[]
  /** Exams with results built, whose draft cards are counted. */
  builtIds: string[]
  /** Exams ready to publish. */
  readyIds: string[]
  /** Draft cards across the ready exams; null until every one is counted. */
  cards: { count: number; capped: boolean } | null
}

export function examBuckets(exams: readonly ExamLike[], draftCards: DraftCards = new Map()): ExamBuckets {
  const draftIds: string[] = []
  const builtIds: string[] = []
  const readyIds: string[] = []
  let count = 0
  let capped = false
  let known = true
  for (const e of exams) {
    if (e.status === 'draft') draftIds.push(e.examId)
    if (!resultsBuilt(e)) continue
    builtIds.push(e.examId)
    if (!readyToPublish(e, draftCards)) continue
    readyIds.push(e.examId)
    const c = draftCards.get(e.examId)
    if (!c) known = false
    else {
      count += c.drafts
      capped = capped || c.capped
    }
  }
  return { draftIds, builtIds, readyIds, cards: known && readyIds.length > 0 ? { count, capped } : null }
}
