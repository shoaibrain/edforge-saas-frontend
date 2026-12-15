/**
 * "Plan this year's exams" (#1204): from how the school runs exams and the
 * year's terms, the draft exams to create. Nothing is scheduled; every exam
 * sits inside its term, a term's exam window when it has one.
 */
import type { Term } from './dates'
import { suggestExamName, type NameWords } from './name'

export type PlanScheme = 'terminals' | 'unitFinal' | 'monthly'

export const SCHEME_TYPES: Record<PlanScheme, readonly string[]> = {
  terminals: ['terminal'],
  unitFinal: ['unit_test', 'terminal', 'final'],
  monthly: ['monthly_test', 'terminal'],
}

export interface PlannedExam {
  key: string
  termId: string
  type: string
  name: string
  startDate: string
  endDate: string
  grades: string[]
  /** An exam with this name already exists this year: it is not created again. */
  existing: boolean
}

const DAY = 86_400_000
const toMs = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`)
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const add = (d: string, n: number) => iso(toMs(d) + n * DAY)
const clamp = (d: string, lo: string, hi: string) => (d < lo ? lo : d > hi ? hi : d)

/** The term's exam window, else its last week. */
export function examWindow(term: Term): { start: string; end: string } {
  if (term.examStartDate && term.examEndDate && term.examStartDate <= term.examEndDate) return { start: term.examStartDate.slice(0, 10), end: term.examEndDate.slice(0, 10) }
  return { start: clamp(add(term.endDate, -6), term.startDate, term.endDate), end: term.endDate }
}

/** Where a term's tests go: the middle of the term for a unit test, the last days of each month for monthly tests; always before the exam window. */
function testDays(term: Term, scheme: PlanScheme): Array<{ start: string; end: string }> {
  const win = examWindow(term)
  const last = add(win.start, -1)
  if (last < term.startDate) return []
  if (scheme === 'unitFinal') {
    const mid = add(term.startDate, Math.floor((toMs(term.endDate) - toMs(term.startDate)) / DAY / 2))
    const start = clamp(mid, term.startDate, last)
    return [{ start, end: start }]
  }
  const out: Array<{ start: string; end: string }> = []
  let cursor = new Date(`${term.startDate.slice(0, 7)}-01T00:00:00Z`)
  while (iso(cursor.getTime()) <= last) {
    const monthEnd = iso(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0))
    const end = clamp(monthEnd, term.startDate, last)
    const start = clamp(add(end, -2), term.startDate, end)
    if (end >= term.startDate) out.push({ start, end })
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1))
  }
  return out
}

export function planYear(input: {
  scheme: PlanScheme
  terms: readonly Term[]
  grades: readonly string[]
  /** The year's existing exam names (lower-cased compare). */
  existingNames: readonly string[]
  yearLabel?: string
  words: (type: string) => NameWords
  gradeSuffix?: string
  isWholeSchool: boolean
}): PlannedExam[] {
  const { scheme, terms, grades, existingNames, yearLabel, words, gradeSuffix, isWholeSchool } = input
  if (grades.length === 0) return []
  const taken = existingNames.map((n) => n.trim().toLowerCase())
  const names: string[] = []
  const out: PlannedExam[] = []
  const lastIdx = terms.length - 1
  const push = (term: Term, type: string, start: string, end: string, count: number) => {
    const name = suggestExamName({ type, term, yearLabel, existing: names, words: words(type), gradeSuffix, isWholeSchool, termTypeCount: count })
    names.push(name)
    out.push({ key: `${term.id}:${type}:${start}`, termId: term.id, type, name, startDate: start, endDate: end, grades: [...grades], existing: taken.includes(name.trim().toLowerCase()) })
  }
  terms.forEach((term, i) => {
    if (scheme !== 'terminals') {
      const tests = testDays(term, scheme)
      const type = scheme === 'unitFinal' ? 'unit_test' : 'monthly_test'
      tests.forEach((d, n) => push(term, type, d.start, d.end, n))
    }
    const win = examWindow(term)
    push(term, scheme === 'unitFinal' && i === lastIdx ? 'final' : 'terminal', win.start, win.end, 0)
  })
  return out.sort((a, b) => a.startDate.localeCompare(b.startDate))
}
