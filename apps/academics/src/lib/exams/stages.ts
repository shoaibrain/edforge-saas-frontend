/**
 * The stages the Exams list sorts the year's exams into, one per status, on
 * every width (S8-07; the phone's board A3): "Ready to publish" (closed),
 * "Entering marks", "Coming up" (draft and scheduled), "Published".
 */
import type { ExamResponseDto, ExamStatus } from '@aibrains/shared-types'

export type ExamStageKey = 'ready' | 'marking' | 'coming' | 'published'

export interface ExamStage {
  key: ExamStageKey
  /** The stage's name (i18n key). */
  label: string
  statuses: readonly ExamStatus[]
}

export const EXAM_STAGES: readonly ExamStage[] = [
  { key: 'ready', label: 'phoneLists.exams.ready', statuses: ['closed'] },
  { key: 'marking', label: 'phoneLists.exams.marking', statuses: ['in_progress'] },
  { key: 'coming', label: 'phoneLists.exams.coming', statuses: ['draft', 'scheduled'] },
  { key: 'published', label: 'phoneLists.exams.published', statuses: ['published'] },
]

export function stageOf(status: ExamStatus): ExamStage {
  return EXAM_STAGES.find((s) => s.statuses.includes(status)) ?? EXAM_STAGES[2]!
}

export interface ExamStageGroup<E> {
  stage: ExamStage
  rows: E[]
}

/** The rows by stage, in stage order, keeping each stage's rows in the order given; empty stages left out. */
export function groupByStage<E extends Pick<ExamResponseDto, 'status'>>(rows: readonly E[]): ExamStageGroup<E>[] {
  return EXAM_STAGES.map((stage) => ({ stage, rows: rows.filter((e) => stage.statuses.includes(e.status)) })).filter((g) => g.rows.length > 0)
}

/** Group rows show from a full page up (the list board drops them under 25 rows). */
export const STAGE_ROWS_FROM = 25
