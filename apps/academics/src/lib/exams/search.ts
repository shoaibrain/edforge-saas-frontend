/**
 * URL search state for the exam pages (plan §4.3). Unknown or malformed
 * values are dropped, so a stale or hand-edited link still opens the page.
 * Student names, roll and EMIS numbers never live in the URL.
 */
import type { ExamStatus } from '@aibrains/shared-types'

const str = (v: unknown, max = 120): string | undefined => (typeof v === 'string' && v.trim() && v.length <= max ? v : undefined)
const pick = <T extends string>(v: unknown, allowed: readonly T[]): T | undefined => (typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : undefined)
const int = (v: unknown, min: number, max: number): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined
}

export const EXAM_CHIPS = ['draft', 'scheduled', 'in_progress', 'closed', 'published'] as const satisfies readonly ExamStatus[]
export const EXAM_FLAGS = ['live', 'failed', 'ready', 'empty', 'action'] as const
const EXAM_SORTS = ['soonest', 'latest', 'name'] as const

export type ExamFlag = (typeof EXAM_FLAGS)[number]
export type ExamSort = (typeof EXAM_SORTS)[number]

export interface ExamsSearch {
  term?: string
  grade?: string
  type?: string
  chip?: (typeof EXAM_CHIPS)[number]
  flag?: ExamFlag
  sort?: ExamSort
  group?: 'grade'
  q?: string
  sel?: string
  page?: number
  size?: number
  /** The phone list's filters (`encodeFilters`). */
  filters?: string
  /** `table` opens the earlier desktop table, for the jobs the new list doesn't have yet. */
  view?: 'table'
  /** An earlier academic year's exams, opened from the list's Earlier years. */
  year?: string
}

export function validateExamsSearch(s: Record<string, unknown>): ExamsSearch {
  return {
    term: str(s.term),
    grade: str(s.grade, 12),
    type: str(s.type, 40),
    chip: pick(s.chip, EXAM_CHIPS),
    flag: pick(s.flag, EXAM_FLAGS),
    sort: pick(s.sort, EXAM_SORTS),
    group: pick(s.group, ['grade'] as const),
    q: str(s.q, 100),
    sel: str(s.sel),
    page: int(s.page, 1, 10_000),
    size: pick(String(s.size ?? ''), ['25', '50', '100'] as const) ? Number(s.size) : undefined,
    filters: str(s.filters, 500),
    view: pick(s.view, ['table'] as const),
    year: str(s.year),
  }
}

const DETAIL_TABS = ['overview', 'subjects', 'marks', 'cards'] as const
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
  /** A teacher reading the schedule of an exam being scored. */
  stage?: 'schedule'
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
    stage: pick(s.stage, ['schedule'] as const),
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
