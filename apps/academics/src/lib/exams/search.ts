/**
 * URL search state for the exam pages (plan §4.3). Unknown or malformed
 * values are dropped, so a stale or hand-edited link still opens the page.
 * Student names, roll and EMIS numbers never live in the URL.
 */
import type { ExamStatus } from '@aibrains/shared-types'

const str = (v: unknown, max = 120): string | undefined => (typeof v === 'string' && v.trim() && v.length <= max ? v : undefined)
const pick = <T extends string>(v: unknown, allowed: readonly T[]): T | undefined => (typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : undefined)

const EXAM_STAGES = ['draft', 'scheduled', 'in_progress', 'closed', 'published', 'owed'] as const satisfies readonly (ExamStatus | 'owed')[]

/** The Exams list's address (AC-11): the stage preset, an earlier year, the open row. */
export interface ExamsSearch {
  stage?: (typeof EXAM_STAGES)[number]
  year?: string
  /** The Cards view (the list is the default). */
  view?: 'cards'
  sel?: string
}

/** An older link's `flag=ready` or `chip=<status>` opens on that stage. */
export function validateExamsSearch(s: Record<string, unknown>): ExamsSearch {
  return {
    stage: pick(s.stage, EXAM_STAGES) ?? (s.flag === 'ready' ? 'closed' : pick(s.chip, EXAM_STAGES)),
    year: str(s.year),
    view: pick(s.view, ['cards'] as const),
    sel: str(s.sel),
  }
}

export const DETAIL_TABS = ['overview', 'subjects', 'marks', 'cards'] as const
export type DetailTab = (typeof DETAIL_TABS)[number]

export interface ExamDetailSearch {
  tab?: DetailTab
  paper?: string
  grade?: string
  section?: string
  marks?: 'todo' | 'done' | 'below'
  card?: string
  cardsChip?: 'ng' | 'noRemark'
  cardsGrade?: string
}

export function validateExamDetailSearch(s: Record<string, unknown>): ExamDetailSearch {
  return {
    tab: pick(s.tab, DETAIL_TABS),
    paper: str(s.paper),
    grade: str(s.grade, 12),
    section: str(s.section),
    marks: pick(s.marks, ['todo', 'done', 'below'] as const),
    card: str(s.card),
    cardsChip: pick(s.cardsChip, ['ng', 'noRemark'] as const),
    cardsGrade: str(s.cardsGrade, 12),
  }
}

export interface ExamFormSearch {
  copyFrom?: string
  type?: string
  term?: string
}

export function validateExamFormSearch(s: Record<string, unknown>): ExamFormSearch {
  return { copyFrom: str(s.copyFrom), type: str(s.type, 40), term: str(s.term) }
}
