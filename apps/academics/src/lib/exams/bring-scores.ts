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
  /** The exam or student number the school prints on its sheets. */
  number?: string
}

export interface SheetColumns {
  name: number | null
  number: number | null
  /** Part code to column; a paper without parts reads WHOLE. */
  parts: Record<string, number>
}

export interface SheetRow {
  /** The row number in the file, as a spreadsheet shows it. */
  line: number
  name: string
  number: string
  enrollmentId: string | null
  values: Record<string, string>
}

export type QuestionKind = 'absent' | 'over' | 'half' | 'differ' | 'stranger'

export interface SheetQuestion {
  id: string
  kind: QuestionKind
  /** The rows it covers, by enrollment (stranger: none). */
  ids: string[]
  lines: number[]
  /** The part it is about (over, half), when one. */
  part?: string
  /** differ: what is saved and what the sheet says, per row. */
  changes?: { id: string; saved: string; sheet: string }[]
  /** stranger: the name as the sheet wrote it. */
  name?: string
}

/** The answer kept for a question: the first choice goes on, the second holds back. */
export type SheetAnswer = 'use' | 'skip'

const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const NAME = ['name', 'student', 'student name', 'full name', 'learner']
const NUMBER = ['exam no', 'exam number', 'exam', 'no', 'number', 'student number', 'student no', 'student id', 'id', 'roll no', 'sr no', 'symbol no']
const ABSENT = /^(ab|abs|absent)$/i

/** Which column is which, by heading: name, number, then each part by its label, code or first two letters ("TH"). */
export function matchColumns(headers: readonly unknown[], parts: readonly ScorePart[]): SheetColumns {
  const h = headers.map(norm)
  const find = (names: readonly string[]) => {
    const at = h.findIndex((x) => names.includes(x))
    return at === -1 ? null : at
  }
  const out: SheetColumns = { name: find(NAME), number: find(NUMBER), parts: {} }
  for (const p of parts) {
    const words = p.code === WHOLE ? ['score', 'scores', 'marks', 'mark', 'total', norm(p.label)] : [norm(p.label), norm(p.code), norm(p.code).slice(0, 2), norm(p.label).slice(0, 2)]
    const at = h.findIndex((x, i) => i !== out.name && i !== out.number && !Object.values(out.parts).includes(i) && words.includes(x))
    if (at !== -1) out.parts[p.code] = at
  }
  return out
}

/** The first row that names a student column and every part: the heading row. Rows above it are titles. */
export function headingRow(rows: readonly (readonly unknown[])[], parts: readonly ScorePart[]): number {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const c = matchColumns(rows[i] ?? [], parts)
    if ((c.name !== null || c.number !== null) && Object.keys(c.parts).length === parts.length) return i
  }
  return -1
}

const cell = (row: readonly unknown[], at: number | null) => (at === null ? '' : String(row[at] ?? '').trim())

/** The sheet's rows under its heading, each matched to a student of the class by number, else by the same name. */
export function readRows(rows: readonly (readonly unknown[])[], head: number, cols: SheetColumns, students: readonly SheetStudent[]): SheetRow[] {
  const byNumber = new Map(students.filter((s) => s.number).map((s) => [norm(s.number), s.enrollmentId]))
  const byName = new Map<string, string | null>()
  for (const s of students) byName.set(norm(s.name), byName.has(norm(s.name)) ? null : s.enrollmentId)
  const out: SheetRow[] = []
  for (let i = head + 1; i < rows.length; i++) {
    const r = rows[i] ?? []
    const name = cell(r, cols.name)
    const number = cell(r, cols.number)
    const values = Object.fromEntries(Object.entries(cols.parts).map(([code, at]) => [code, cell(r, at)]))
    if (!name && !number && Object.values(values).every((v) => !v)) continue
    const enrollmentId = (number && byNumber.get(norm(number))) || (name ? byName.get(norm(name)) ?? null : null)
    out.push({ line: i + 1, name, number, enrollmentId: enrollmentId ?? null, values })
  }
  return out
}

/** The edit a sheet row makes, before any answer. */
export function rowEdit(row: SheetRow, parts: readonly ScorePart[]): MarkEdit {
  if (parts.length === 1 && parts[0]!.code === WHOLE) return { text: row.values[WHOLE] ?? '' }
  return { components: Object.fromEntries(parts.map((p) => [p.code, row.values[p.code] ?? ''])) }
}

const numeric = (v: string) => v !== '' && Number.isFinite(Number(v))
const same = (a: string, b: string) => (numeric(a) && numeric(b) ? Number(a) === Number(b) : a.trim() === b.trim())

/**
 * Every doubt, asked once for all the rows it covers: cells that say absent, scores over a part or not on a whole or
 * half point, scores that differ from what is saved, and rows for someone not in the class.
 */
export function sheetQuestions(rows: readonly SheetRow[], parts: readonly ScorePart[], saved: ReadonlyMap<string, MarkEdit>): SheetQuestion[] {
  const out: SheetQuestion[] = []
  const absent = rows.filter((r) => r.enrollmentId && parts.some((p) => ABSENT.test(r.values[p.code] ?? '')))
  if (absent.length) out.push({ id: 'absent', kind: 'absent', ids: absent.map((r) => r.enrollmentId!), lines: absent.map((r) => r.line) })
  for (const p of parts) {
    for (const kind of ['over', 'half'] as const) {
      const hit = rows.filter((r) => {
        const v = r.values[p.code] ?? ''
        return r.enrollmentId && !ABSENT.test(v) && scoreProblem(v, p) === kind
      })
      if (hit.length) out.push({ id: `${kind}:${p.code}`, kind, part: p.code, ids: hit.map((r) => r.enrollmentId!), lines: hit.map((r) => r.line) })
    }
  }
  const changes: { id: string; saved: string; sheet: string; line: number }[] = []
  for (const r of rows) {
    if (!r.enrollmentId || out.some((q) => q.ids.includes(r.enrollmentId!))) continue
    const was = saved.get(r.enrollmentId)
    if (!was || was.notTaking) continue
    const diff = parts.filter((p) => typedOf(was, p.code).trim() !== '' && !same(typedOf(was, p.code), r.values[p.code] ?? ''))
    for (const p of diff) changes.push({ id: r.enrollmentId, saved: typedOf(was, p.code), sheet: r.values[p.code] ?? '', line: r.line })
  }
  if (changes.length) out.push({ id: 'differ', kind: 'differ', ids: [...new Set(changes.map((c) => c.id))], lines: changes.map((c) => c.line), changes: changes.map(({ line: _l, ...c }) => c) })
  for (const r of rows) if (!r.enrollmentId) out.push({ id: `stranger:${r.line}`, kind: 'stranger', ids: [], lines: [r.line], name: r.name || r.number })
  return out
}

export interface SheetOutcome {
  /** What goes in, by enrollment. */
  edits: Record<string, MarkEdit>
  /** Questions not answered yet. */
  left: number
}

/** What Add writes once the answers are in: a row goes in only when every part can stand. */
export function sheetOutcome(rows: readonly SheetRow[], parts: readonly ScorePart[], questions: readonly SheetQuestion[], answers: Readonly<Record<string, SheetAnswer>>): SheetOutcome {
  // Only a difference answered "use the sheet" lets its rows in; an absent cell, an impossible score or a row held back stays out.
  const held = new Set<string>()
  for (const q of questions) if (!(q.kind === 'differ' && answers[q.id] === 'use')) q.ids.forEach((id) => held.add(id))
  const edits: Record<string, MarkEdit> = {}
  for (const r of rows) {
    if (!r.enrollmentId || held.has(r.enrollmentId) || edits[r.enrollmentId]) continue
    const e = rowEdit(r, parts)
    if (parts.every((p) => typedOf(e, p.code).trim() !== '' && scoreProblem(typedOf(e, p.code), p) === null)) edits[r.enrollmentId] = e
  }
  return { edits, left: questions.filter((q) => !answers[q.id]).length }
}

/** This class's sheet to fill: names, numbers and a column per part, as CSV. */
export function classSheetCsv(students: readonly SheetStudent[], parts: readonly ScorePart[], heads: { name: string; number: string }): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const head = [heads.name, heads.number, ...parts.map((p) => `${p.label} (${p.full})`)]
  return [head, ...students.map((s) => [s.name, s.number ?? '', ...parts.map(() => '')])].map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n'
}
