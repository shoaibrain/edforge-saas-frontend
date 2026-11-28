/**
 * The Exams list view model (plan §5.1): the term strip, the "In {term}"
 * section, the to-do flags, chips that add up, the filtered and sorted rows.
 * One meaning per figure: every count on the page comes from here.
 */
import type { ExamResponseDto, ExamStatus } from '@aibrains/shared-types'
import { defaultTerm, termContaining, type Term } from './dates'
import type { ExamFlag, ExamsSearch } from './search'
import { EXAM_STATUSES } from './status'

export type FlagKind = Exclude<ExamFlag, 'action'>

export interface DraftCardCount {
  drafts: number
  capped: boolean
}

export interface ExamsViewInput {
  exams: readonly ExamResponseDto[]
  terms: readonly Term[]
  /** Drafts whose papers were read and came back empty. */
  draftsWithoutPapers: ReadonlySet<string>
  draftCards: ReadonlyMap<string, DraftCardCount | undefined>
  search: ExamsSearch
  today: string
  /** Type and term words for search matching. */
  typeLabel?: (type: string) => string
}

/** Results "may have stopped": pending for more than 10 minutes since the last change (a hint only, B5). */
export function mayHaveStopped(exam: Pick<ExamResponseDto, 'status' | 'resultGenerationStatus' | 'updatedAt'>, now = Date.now()): boolean {
  return exam.status === 'closed' && exam.resultGenerationStatus === 'pending' && !!exam.updatedAt && now - Date.parse(exam.updatedAt) > 10 * 60 * 1000
}

export function examFlags(exam: ExamResponseDto, ctx: { today: string; draftsWithoutPapers: ReadonlySet<string>; draftCards: ReadonlyMap<string, DraftCardCount | undefined> }): FlagKind[] {
  const out: FlagKind[] = []
  if (exam.status === 'in_progress' && exam.endDate <= ctx.today) out.push('live')
  if (exam.status === 'closed' && (exam.resultGenerationStatus === 'failed' || mayHaveStopped(exam))) out.push('failed')
  if (exam.status === 'closed' && exam.resultGenerationStatus === 'generated' && (ctx.draftCards.get(exam.examId)?.drafts ?? 1) > 0) out.push('ready')
  if (exam.status === 'draft' && ctx.draftsWithoutPapers.has(exam.examId)) out.push('empty')
  return out
}

export interface StripTerm {
  term: Term
  exams: ExamResponseDto[]
  now: boolean
}

export interface ExamsView {
  /** The term in view, or null for the whole year. */
  term: Term | null
  strip: StripTerm[]
  termSection: { count: number; byStatus: Record<ExamStatus, number>; grades: string[] }
  flags: { live: string[]; failed: string[]; ready: string[]; readyCards: number; readyCapped: boolean; empty: string[] }
  actionIds: Set<string>
  flagsOf: Map<string, FlagKind[]>
  chips: Record<'all' | ExamStatus, number>
  rows: ExamResponseDto[]
  /** Exams outside any term (dates outside every grading period). */
  unplaced: number
}

const byStart = (a: ExamResponseDto, b: ExamResponseDto) => a.startDate.localeCompare(b.startDate)

export function sortExams(exams: readonly ExamResponseDto[], sort: ExamsSearch['sort'], today: string): ExamResponseDto[] {
  const list = [...exams]
  if (sort === 'name') return list.sort((a, b) => a.examName.localeCompare(b.examName))
  if (sort === 'latest') return list.sort((a, b) => b.startDate.localeCompare(a.startDate))
  const ahead = list.filter((e) => e.endDate >= today).sort(byStart)
  const past = list.filter((e) => e.endDate < today).sort((a, b) => b.endDate.localeCompare(a.endDate))
  return [...ahead, ...past]
}

export function termOf(exam: Pick<ExamResponseDto, 'termId' | 'startDate'>, terms: readonly Term[]): Term | undefined {
  return terms.find((t) => t.id === exam.termId) ?? termContaining(terms, exam.startDate)
}

export function buildExamsView(input: ExamsViewInput): ExamsView {
  const { exams, terms, search, today } = input
  const term = search.term === 'all' ? null : (terms.find((t) => t.id === search.term) ?? defaultTerm(terms, today) ?? null)
  const nowTerm = termContaining(terms, today)

  const flagsOf = new Map<string, FlagKind[]>()
  const flags: ExamsView['flags'] = { live: [], failed: [], ready: [], readyCards: 0, readyCapped: false, empty: [] }
  for (const e of exams) {
    const f = examFlags(e, input)
    flagsOf.set(e.examId, f)
    for (const k of f) flags[k].push(e.examId)
    if (f.includes('ready')) {
      const c = input.draftCards.get(e.examId)
      flags.readyCards += c?.drafts ?? 0
      if (!c || c.capped) flags.readyCapped = flags.readyCapped || !!c?.capped
    }
  }
  const actionIds = new Set([...flags.live, ...flags.failed, ...flags.ready, ...flags.empty])

  const strip = terms.map((t) => ({ term: t, exams: exams.filter((e) => termOf(e, terms)?.id === t.id).sort(byStart), now: nowTerm?.id === t.id }))
  const inTerm = term ? exams.filter((e) => termOf(e, terms)?.id === term.id) : [...exams]

  const q = search.q?.trim().toLowerCase()
  const narrowed = inTerm.filter(
    (e) =>
      (!search.grade || (e.gradeLevels ?? []).includes(search.grade)) &&
      (!search.type || e.examType === search.type) &&
      (!q || e.examName.toLowerCase().includes(q) || (input.typeLabel?.(e.examType) ?? e.examType).toLowerCase().includes(q)),
  )

  const chips = { all: narrowed.length } as Record<'all' | ExamStatus, number>
  for (const s of EXAM_STATUSES) chips[s] = narrowed.filter((e) => e.status === s).length

  const byStatus = {} as Record<ExamStatus, number>
  for (const s of EXAM_STATUSES) byStatus[s] = inTerm.filter((e) => e.status === s).length
  const grades = [...new Set(inTerm.flatMap((e) => e.gradeLevels ?? []))]

  let rows: ExamResponseDto[]
  if (search.flag) {
    const ids = search.flag === 'action' ? actionIds : new Set(flags[search.flag])
    rows = exams.filter((e) => ids.has(e.examId))
  } else {
    rows = search.chip ? narrowed.filter((e) => e.status === search.chip) : narrowed
  }

  return {
    term,
    strip,
    termSection: { count: inTerm.length, byStatus, grades },
    flags,
    actionIds,
    flagsOf,
    chips,
    rows: sortExams(rows, search.sort, today),
    unplaced: exams.filter((e) => !termOf(e, terms)).length,
  }
}

/** Rows grouped under each grade (an exam appears under each of its grades); legacy exams without grades last. */
export function groupByGrade(rows: readonly ExamResponseDto[], order: readonly string[]): Array<{ grade: string | null; rows: ExamResponseDto[] }> {
  const map = new Map<string | null, ExamResponseDto[]>()
  for (const r of rows) {
    const gs = r.gradeLevels?.length ? r.gradeLevels : [null]
    for (const g of gs) map.set(g, [...(map.get(g) ?? []), r])
  }
  const rank = (g: string | null) => (g === null ? Number.MAX_SAFE_INTEGER : order.indexOf(g) === -1 ? order.length : order.indexOf(g))
  return [...map.entries()].sort((a, b) => rank(a[0]) - rank(b[0])).map(([grade, rs]) => ({ grade, rows: rs }))
}
