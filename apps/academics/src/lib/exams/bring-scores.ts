/**
 * Bring scores in (design `academics-classes-marks-bring`), the spreadsheet way: a sheet's rows become one paper's
 * scores. Columns are matched by their heading, each row by exam number then by name, and every doubt is asked once
 * for all the rows it covers (Check). THE RULE holds here as on Enter scores: an impossible score never goes in.
 */
import type { MarkEdit } from './marks'
import { scoreProblem, typedOf, WHOLE, type ScorePart } from './enter-scores'

export interface SheetStudent {
  enrollmentId: string
  name: string
  /** The exam (roll) number the school prints on its sheets, and the student number. */
  examNumber?: string
  number?: string
}

export interface SheetColumns {
  name: number | null
  number: number | null
  /** Part code to column; a paper without parts reads WHOLE. */
  parts: Record<string, number>
  /** Parts two columns could be: nothing is guessed. */
  twice: { part: string; columns: string[] }[]
}

export interface SheetRow {
  /** The row number in the file, as a spreadsheet shows it. */
  line: number
  name: string
  number: string
  enrollmentId: string | null
  /** The name and the number don't agree on who this is. */
  mismatch: boolean
  /** Two students of the class have this name and no number tells them apart. */
  shared: boolean
  values: Record<string, string>
}

type QuestionKind = 'absent' | 'over' | 'notScore' | 'half' | 'repeated' | 'mismatch' | 'differ' | 'stranger'

export interface SheetQuestion {
  id: string
  kind: QuestionKind
  /** The rows it covers, by enrollment (stranger: none). */
  ids: string[]
  lines: number[]
  /** The part it is about (over, notScore, half). */
  part?: string
  /** differ: what is saved (null: not taking the paper) and what the sheet says, per row. */
  changes?: { id: string; saved: string | null; sheet: string; part: string }[]
  /** stranger, mismatch: the row as the sheet wrote it. */
  name?: string
  number?: string
  shared?: boolean
  /** mismatch: the student already has a row of their own, so this one can only be left out. */
  only?: boolean
}

/** The answer kept for a question: the first choice goes on, the second holds back. */
export type SheetAnswer = 'use' | 'skip'

const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()

const NAME = ['name', 'student name', 'full name', 'student', 'learner']
const NUMBER = ['exam no', 'exam number', 'roll no', 'symbol no', 'student number', 'student no', 'student id', 'exam', 'number', 'no', 'id']
const WHOLE_WORDS = ['score', 'scores', 'marks', 'mark', 'total']
const ABSENT = /^(ab|abs|absent)$/i

/** "Theory (75)", as the class sheet writes it: the word and the full marks it was made for. */
function heading(raw: unknown): { word: string; of: number | null } {
  const text = String(raw ?? '').trim()
  const m = /^(.*?)\s*\(\s*(\d+(?:\.\d+)?)\s*\)$/.exec(text)
  return m ? { word: norm(m[1]), of: Number(m[2]) } : { word: norm(text), of: null }
}

/**
 * Which column is which, by heading: name, number, then each part by its label, else its code, else its first two
 * letters ("TH"). A column made for other full marks is not this part, and two columns that fit one part match neither.
 */
export function matchColumns(headers: readonly unknown[], parts: readonly ScorePart[], heads?: { name: string; number: string }): SheetColumns {
  const h = headers.map(heading)
  const find = (names: readonly string[]) => {
    for (const n of names) {
      const at = h.findIndex((x) => x.word === n)
      if (at !== -1) return at
    }
    return null
  }
  const out: SheetColumns = {
    name: find(heads ? [norm(heads.name), ...NAME] : NAME),
    number: find(heads ? [norm(heads.number), ...NUMBER] : NUMBER),
    parts: {},
    twice: [],
  }
  const short = (p: ScorePart) => [norm(p.code).slice(0, 2), norm(p.label).slice(0, 2)].filter((w) => parts.every((q) => q === p || (!norm(q.code).startsWith(w) && !norm(q.label).startsWith(w))))
  const tiers: ((p: ScorePart) => string[])[] = [(p) => [norm(p.label)], (p) => (p.code === WHOLE ? [] : [norm(p.code)]), (p) => (p.code === WHOLE ? WHOLE_WORDS : short(p))]
  for (const words of tiers) {
    for (const p of parts) {
      if (out.parts[p.code] !== undefined || out.twice.some((x) => x.part === p.code)) continue
      const taken = [out.name, out.number, ...Object.values(out.parts)]
      const fit = h.flatMap((x, i) => (!taken.includes(i) && words(p).includes(x.word) && (x.of === null || x.of === p.full) ? [i] : []))
      if (fit.length === 1) out.parts[p.code] = fit[0]!
      else if (fit.length > 1) out.twice.push({ part: p.code, columns: fit.map((i) => String(headers[i]).trim()) })
    }
  }
  return out
}

/** The first row that names a student column and every part: the heading row. Rows above it are titles. */
export function headingRow(rows: readonly (readonly unknown[])[], parts: readonly ScorePart[], heads?: { name: string; number: string }): number {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const c = matchColumns(rows[i] ?? [], parts, heads)
    if ((c.name !== null || c.number !== null) && Object.keys(c.parts).length + c.twice.length === parts.length) return i
  }
  return -1
}

const cell = (row: readonly unknown[], at: number | null) => (at === null ? '' : String(row[at] ?? '').trim())

/** A name the same words in any order, or with a middle name left out ("Brooks, Ava"). */
function alike(a: string, b: string) {
  const x = norm(a).split(' ')
  const y = norm(b).split(' ')
  const [few, many] = x.length <= y.length ? [x, y] : [y, x]
  return (few.length === many.length || few.length > 1) && few.every((w) => many.includes(w))
}

/**
 * The sheet's rows under its heading, each matched to a student of the class. `values` is the same sheet read
 * unformatted: scores come from it, so a cell that shows 57 but holds 57.25 is not quietly rounded.
 */
export function readRows(rows: readonly (readonly unknown[])[], head: number, cols: SheetColumns, students: readonly SheetStudent[], values = rows): SheetRow[] {
  const byNumber = new Map<string, SheetStudent | null>()
  for (const s of students) {
    for (const n of new Set([s.examNumber, s.number].map(norm).filter(Boolean))) byNumber.set(n, byNumber.has(n) ? null : s)
  }
  const out: SheetRow[] = []
  for (let i = head + 1; i < rows.length; i++) {
    const r = rows[i] ?? []
    const name = cell(r, cols.name)
    const number = cell(r, cols.number)
    const scores = Object.fromEntries(Object.entries(cols.parts).map(([code, at]) => [code, cell(values[i] ?? [], at)]))
    if (!name && !number && Object.values(scores).every((v) => !v)) continue
    const numbered = number ? byNumber.get(norm(number)) : undefined
    const named = name ? students.filter((s) => alike(s.name, name)) : []
    const exact = named.filter((s) => norm(s.name) === norm(name))
    const byName = exact.length === 1 ? exact[0]! : named.length === 1 ? named[0]! : null
    const found = numbered ?? byName
    const mismatch = !!found && (numbered ? !!name && !alike(numbered.name, name) : !!number && !!(found.examNumber || found.number))
    out.push({ line: i + 1, name, number, enrollmentId: found?.enrollmentId ?? null, mismatch, shared: !found && named.length > 1, values: scores })
  }
  return out
}

/** The edit a sheet row makes, before any answer. */
function rowEdit(row: SheetRow, parts: readonly ScorePart[]): MarkEdit {
  if (parts.length === 1 && parts[0]!.code === WHOLE) return { text: row.values[WHOLE] ?? '' }
  return { components: Object.fromEntries(parts.map((p) => [p.code, row.values[p.code] ?? ''])) }
}

const numeric = (v: string) => v !== '' && Number.isFinite(Number(v))
const same = (a: string, b: string) => (numeric(a) && numeric(b) ? Number(a) === Number(b) : a.trim() === b.trim())

const complete = (edit: MarkEdit, parts: readonly ScorePart[]) => parts.every((p) => typedOf(edit, p.code).trim() !== '' && scoreProblem(typedOf(edit, p.code), p) === null)

const alreadyThere = (edit: MarkEdit, was: MarkEdit | undefined, parts: readonly ScorePart[]) =>
  !!was && !was.notTaking && parts.every((p) => same(typedOf(was, p.code), typedOf(edit, p.code)))

/** Questions whose rows never go in, whatever the answer. */
const HOLDS: QuestionKind[] = ['absent', 'over', 'notScore', 'half', 'repeated']

/**
 * Every doubt, asked once for all the rows it covers: cells that say absent, cells that can't be a score, a student
 * on two rows, a name and number that disagree, scores that differ from what is there, and rows for someone not in
 * the class.
 */
export function sheetQuestions(rows: readonly SheetRow[], parts: readonly ScorePart[], saved: ReadonlyMap<string, MarkEdit>): SheetQuestion[] {
  const out: SheetQuestion[] = []
  const known = rows.filter((r) => r.enrollmentId)
  const ask = (kind: QuestionKind, id: string, hit: readonly SheetRow[], part?: string) => {
    if (hit.length) out.push({ id, kind, part, ids: hit.map((r) => r.enrollmentId!), lines: hit.map((r) => r.line) })
  }
  ask('absent', 'absent', known.filter((r) => parts.some((p) => ABSENT.test(r.values[p.code] ?? ''))))
  for (const p of parts) {
    const found = known.flatMap((r) => {
      const v = r.values[p.code] ?? ''
      const problem = ABSENT.test(v) ? null : scoreProblem(v, p)
      if (!problem) return []
      const kind: QuestionKind = problem === 'half' ? 'half' : Number(v) > p.full ? 'over' : 'notScore'
      return [{ kind, r }]
    })
    for (const kind of ['over', 'notScore', 'half'] as const) ask(kind, `${kind}:${p.code}`, found.filter((x) => x.kind === kind).map((x) => x.r), p.code)
  }
  const own = known.filter((r) => !r.mismatch)
  for (const id of new Set(own.map((r) => r.enrollmentId!))) {
    const theirs = own.filter((r) => r.enrollmentId === id)
    if (theirs.length > 1 && theirs.some((r) => parts.some((p) => !same(r.values[p.code] ?? '', theirs[0]!.values[p.code] ?? '')))) {
      out.push({ id: `repeated:${id}`, kind: 'repeated', ids: [id], lines: theirs.map((r) => r.line) })
    }
  }
  const spare = (r: SheetRow) => r.mismatch && own.some((o) => o.enrollmentId === r.enrollmentId)
  for (const r of known.filter((x) => x.mismatch)) {
    out.push({ id: `mismatch:${r.line}`, kind: 'mismatch', ids: [r.enrollmentId!], lines: [r.line], name: r.name, number: r.number, only: spare(r) })
  }
  const held = new Set(out.filter((q) => HOLDS.includes(q.kind)).flatMap((q) => q.ids))
  const changes: (NonNullable<SheetQuestion['changes']>[number] & { line: number })[] = []
  for (const r of known) {
    const was = saved.get(r.enrollmentId!)
    if (!was || held.has(r.enrollmentId!) || spare(r) || changes.some((c) => c.id === r.enrollmentId)) continue
    const filled = parts.filter((p) => (r.values[p.code] ?? '') !== '')
    if (was.notTaking) {
      if (filled.length === parts.length) changes.push({ id: r.enrollmentId!, saved: null, sheet: filled.map((p) => r.values[p.code]).join(' + '), part: '', line: r.line })
      continue
    }
    for (const p of filled) {
      const there = typedOf(was, p.code).trim()
      if (there !== '' && !same(there, r.values[p.code]!)) changes.push({ id: r.enrollmentId!, saved: there, sheet: r.values[p.code]!, part: p.code, line: r.line })
    }
  }
  if (changes.length) {
    // The id holds what is being replaced, so an answer never covers a change that wasn't on screen when it was given.
    const id = `differ:${changes.map((c) => `${c.id}/${c.part}/${c.saved}/${c.sheet}`).join(',')}`
    out.push({ id, kind: 'differ', ids: [...new Set(changes.map((c) => c.id))], lines: changes.map((c) => c.line), changes: changes.map(({ line: _l, ...c }) => c) })
  }
  for (const r of rows) if (!r.enrollmentId) out.push({ id: `stranger:${r.line}`, kind: 'stranger', ids: [], lines: [r.line], name: r.name || r.number, shared: r.shared })
  return out
}

export interface SheetOutcome {
  /** What goes in, by enrollment. */
  edits: Record<string, MarkEdit>
  /** Rows that match what is saved already: nothing to write. */
  same: number
  /** Students whose row has a score missing and no other question. */
  blank: string[]
  /** Questions not answered yet. */
  left: number
}

/** What Add writes once the answers are in: a row goes in only when every part can stand and it changes something. */
export function sheetOutcome(
  rows: readonly SheetRow[],
  parts: readonly ScorePart[],
  questions: readonly SheetQuestion[],
  answers: Readonly<Record<string, SheetAnswer>>,
  saved: ReadonlyMap<string, MarkEdit> = new Map(),
): SheetOutcome {
  const held = new Set(questions.filter((q) => HOLDS.includes(q.kind) || (q.kind === 'differ' && answers[q.id] !== 'use')).flatMap((q) => q.ids))
  const edits: Record<string, MarkEdit> = {}
  const there = new Set<string>()
  const blank = new Set<string>()
  for (const r of rows) {
    const id = r.enrollmentId
    if (!id || held.has(id) || edits[id] || there.has(id)) continue
    const doubt = questions.find((q) => q.id === `mismatch:${r.line}`)
    if (doubt && (doubt.only || answers[doubt.id] !== 'use')) continue
    const e = rowEdit(r, parts)
    if (!complete(e, parts)) blank.add(id)
    else if (alreadyThere(e, saved.get(id), parts)) there.add(id)
    else edits[id] = e
  }
  return { edits, same: there.size, blank: [...blank].filter((id) => !edits[id] && !there.has(id)), left: questions.filter((q) => !answers[q.id]).length }
}

/** This class's sheet to fill: names, numbers and a column per part, as CSV. */
export function classSheetCsv(students: readonly SheetStudent[], parts: readonly ScorePart[], heads: { name: string; number: string }): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const head = [heads.name, heads.number, ...parts.map((p) => `${p.label} (${p.full})`)]
  return [head, ...students.map((s) => [s.name, s.examNumber ?? s.number ?? '', ...parts.map(() => '')])].map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n'
}
