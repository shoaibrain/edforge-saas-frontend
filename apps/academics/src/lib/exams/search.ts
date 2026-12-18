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
  sel?: string
}

/** An older link's `flag=ready` or `chip=<status>` opens on that stage. */
export function validateExamsSearch(s: Record<string, unknown>): ExamsSearch {
  return {
    stage: pick(s.stage, EXAM_STAGES) ?? (s.flag === 'ready' ? 'closed' : pick(s.chip, EXAM_STAGES)),
    year: str(s.year),
    sel: str(s.sel),
  }
}

/** An exam's page; an older link's `?tab=marks` (with its paper, grade and class) is sent on to the mark ledger. */
export interface ExamDetailSearch {
  tab?: 'marks'
  paper?: string
  grade?: string
  section?: string
}

export function validateExamDetailSearch(s: Record<string, unknown>): ExamDetailSearch {
  return {
    tab: pick(s.tab, ['marks'] as const),
    paper: str(s.paper),
    grade: str(s.grade, 12),
    section: str(s.section),
  }
}

/** The mark ledger's address (AC-10): one paper, its grade, and optionally one class of it. */
export interface ExamMarksSearch {
  paper?: string
  grade?: string
  section?: string
  /** Bring marks in from a spreadsheet, over the ledger. */
  bring?: 'sheet'
}

export function validateExamMarksSearch(s: Record<string, unknown>): ExamMarksSearch {
  return { paper: str(s.paper), grade: str(s.grade, 12), section: str(s.section), ...(s.bring === 'sheet' ? { bring: 'sheet' as const } : {}) }
}

export interface ExamFormSearch {
  copyFrom?: string
  type?: string
  term?: string
}

export function validateExamFormSearch(s: Record<string, unknown>): ExamFormSearch {
  return { copyFrom: str(s.copyFrom), type: str(s.type, 40), term: str(s.term) }
}
