/**
 * Editing a grading policy: the draft the editor holds, its live checks
 * (gaps, overlaps, start at 0, reach 100, pass mark starts a letter, weights
 * total 100), the payload it saves and which scores would change letter.
 * Terminal-fail letters (NG) sit outside the scale and are not checked for
 * gaps. A Division scheme adds bands by aggregate percent.
 */
import { letterBands, type PolicyLike } from './policy'

export type RoundingRule = 'nearest' | 'up' | 'down'
export type GpaScale = '4.0' | '5.0'
export type SchemeType = 'letter_gpa' | 'division'

export interface DraftLetter {
  key: string
  letter: string
  from: string
  to: string
  gpa: string
}

export interface DraftDivision {
  key: string
  label: string
  min: string
}

export interface DraftCategory {
  key: string
  categoryId: string
  name: string
  weight: string
  usually: '' | 'formative' | 'summative'
  dropLowest: string
}

export interface Draft {
  name: string
  description: string
  isDefault: boolean
  gpaScale: GpaScale
  letters: DraftLetter[]
  /** Keep or add the NG (not graded, terminal fail) letter. */
  ng: boolean
  passMark: string
  categories: DraftCategory[]
  rounding: RoundingRule
  scheme: SchemeType
  /** Highest first; used only by the Division scheme. */
  divisions: DraftDivision[]
}

export interface SavedPolicy {
  policyName: string
  description?: string
  isDefault: boolean
  gpaScale: GpaScale
  letterGrades: { letter: string; minPercentage: number; maxPercentage: number; gpaPoints: number; isPassing: boolean; isTerminalFail?: boolean; displayName?: string }[]
  categoryWeights: { categoryId: string; categoryName: string; weight: number; defaultAssessmentCategory?: 'formative' | 'summative'; dropLowest?: number }[]
  dropLowestScores?: { categoryId: string; count: number }[]
  roundingRule: RoundingRule
  minimumPassingGrade: number
  schemeType?: SchemeType
  divisions?: { label: string; minPercentage: number }[]
}

let seq = 0
const key = () => `k${(seq += 1)}`
const num = (v: string) => (v.trim() === '' ? NaN : Number(v))
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100))

/** The terminal-fail letter a policy gets when NG is turned on and it had none. */
const NG_LETTER = { letter: 'NG', minPercentage: 0, maxPercentage: 0, gpaPoints: 0, isPassing: false, isTerminalFail: true }

/** A sensible starting scale for a new policy: A+ to E, pass at 35 (the NEB letters). */
export const STARTER_LETTERS: [string, number, number, number][] = [
  ['A+', 90, 100, 4.0],
  ['A', 80, 89.99, 3.6],
  ['B+', 70, 79.99, 3.2],
  ['B', 60, 69.99, 2.8],
  ['C+', 50, 59.99, 2.4],
  ['C', 40, 49.99, 2.0],
  ['D', 35, 39.99, 1.6],
  ['E', 0, 34.99, 0.8],
]

export function draftFrom(policy: SavedPolicy | null): Draft {
  if (!policy) {
    return {
      name: '',
      description: '',
      isDefault: false,
      gpaScale: '4.0',
      letters: STARTER_LETTERS.map(([letter, from, to, gpa]) => ({ key: key(), letter, from: fmt(from), to: fmt(to), gpa: fmt(gpa) })),
      ng: false,
      passMark: '35',
      categories: [{ key: key(), categoryId: '', name: '', weight: '100', usually: '', dropLowest: '0' }],
      rounding: 'nearest',
      scheme: 'letter_gpa',
      divisions: [],
    }
  }
  const drops = new Map((policy.dropLowestScores ?? []).map((d) => [d.categoryId, d.count]))
  return {
    name: policy.policyName,
    description: policy.description ?? '',
    isDefault: policy.isDefault,
    gpaScale: policy.gpaScale,
    letters: policy.letterGrades
      .filter((l) => !l.isTerminalFail)
      .sort((a, b) => b.minPercentage - a.minPercentage)
      .map((l) => ({ key: key(), letter: l.letter, from: fmt(l.minPercentage), to: fmt(l.maxPercentage), gpa: fmt(l.gpaPoints) })),
    ng: policy.letterGrades.some((l) => l.isTerminalFail),
    passMark: fmt(policy.minimumPassingGrade),
    categories: policy.categoryWeights.map((c) => ({
      key: key(),
      categoryId: c.categoryId,
      name: c.categoryName,
      weight: fmt(c.weight),
      usually: c.defaultAssessmentCategory ?? '',
      dropLowest: String(drops.get(c.categoryId) ?? c.dropLowest ?? 0),
    })),
    rounding: policy.roundingRule,
    scheme: policy.schemeType ?? 'letter_gpa',
    divisions: [...(policy.divisions ?? [])]
      .sort((a, b) => b.minPercentage - a.minPercentage)
      .map((b) => ({ key: key(), label: b.label, min: fmt(b.minPercentage) })),
  }
}

export type ProblemCode =
  | 'nameRequired'
  | 'letterRequired'
  | 'letterDuplicate'
  | 'rangeInvalid'
  | 'gpaInvalid'
  | 'startZero'
  | 'reach100'
  | 'gap'
  | 'overlap'
  | 'passInvalid'
  | 'passNotStart'
  | 'categoryRequired'
  | 'categoryDuplicate'
  | 'weightInvalid'
  | 'weightsTotal'
  | 'dropInvalid'
  | 'divisionsRequired'
  | 'divisionLabelRequired'
  | 'divisionMinInvalid'
  | 'divisionDuplicate'

export interface Problem {
  code: ProblemCode
  /** Where to send focus: 'name', 'pass', 'letters', 'categories', 'divisions', or `letter:<key>` / `category:<key>` / `division:<key>`. */
  target: string
  values?: Record<string, string | number>
}

/** Every problem in the draft, in the order the editor shows its sections. */
export function validateDraft(d: Draft): Problem[] {
  const out: Problem[] = []
  if (!d.name.trim()) out.push({ code: 'nameRequired', target: 'name' })

  const maxGpa = Number(d.gpaScale)
  const seen = new Set<string>()
  for (const l of d.letters) {
    const letter = l.letter.trim().toUpperCase()
    if (!letter) out.push({ code: 'letterRequired', target: `letter:${l.key}` })
    else if (seen.has(letter)) out.push({ code: 'letterDuplicate', target: `letter:${l.key}`, values: { letter: l.letter.trim() } })
    seen.add(letter)
    const from = num(l.from)
    const to = num(l.to)
    if (!(from >= 0 && to <= 100 && from <= to)) out.push({ code: 'rangeInvalid', target: `letter:${l.key}`, values: { letter: l.letter || '?' } })
    const gpa = num(l.gpa)
    if (!(gpa >= 0 && gpa <= maxGpa)) out.push({ code: 'gpaInvalid', target: `letter:${l.key}`, values: { letter: l.letter || '?', max: d.gpaScale } })
  }

  const ranged = d.letters
    .map((l) => ({ l, from: num(l.from), to: num(l.to) }))
    .filter((x) => Number.isFinite(x.from) && Number.isFinite(x.to))
    .sort((a, b) => a.from - b.from)
  if (ranged.length) {
    if (ranged[0].from > 0) out.push({ code: 'startZero', target: `letter:${ranged[0].l.key}`, values: { letter: ranged[0].l.letter } })
    const top = ranged[ranged.length - 1]
    if (top.to < 100) out.push({ code: 'reach100', target: `letter:${top.l.key}`, values: { letter: top.l.letter } })
    for (let i = 1; i < ranged.length; i += 1) {
      const prev = ranged[i - 1]
      const cur = ranged[i]
      if (cur.from <= prev.to) out.push({ code: 'overlap', target: `letter:${cur.l.key}`, values: { a: prev.l.letter, b: cur.l.letter } })
      else if (cur.from - prev.to > 0.011) out.push({ code: 'gap', target: `letter:${cur.l.key}`, values: { from: fmt(prev.to + 0.01), to: fmt(cur.from - 0.01), a: prev.l.letter, b: cur.l.letter } })
    }
  }

  const pass = num(d.passMark)
  if (!(pass >= 0 && pass <= 100)) out.push({ code: 'passInvalid', target: 'pass' })
  else if (ranged.length && !ranged.some((x) => x.from === pass)) out.push({ code: 'passNotStart', target: 'pass', values: { mark: fmt(pass) } })

  const names = new Set<string>()
  for (const c of d.categories) {
    const name = c.name.trim().toLowerCase()
    if (!name) out.push({ code: 'categoryRequired', target: `category:${c.key}` })
    else if (names.has(name)) out.push({ code: 'categoryDuplicate', target: `category:${c.key}`, values: { name: c.name.trim() } })
    names.add(name)
    const w = num(c.weight)
    if (!(w >= 0 && w <= 100)) out.push({ code: 'weightInvalid', target: `category:${c.key}`, values: { name: c.name || '?' } })
    const drop = num(c.dropLowest || '0')
    if (!(Number.isInteger(drop) && drop >= 0 && drop <= 10)) out.push({ code: 'dropInvalid', target: `category:${c.key}`, values: { name: c.name || '?' } })
  }
  const total = d.categories.reduce((n, c) => n + (num(c.weight) || 0), 0)
  if (d.categories.length > 0 && Math.abs(total - 100) > 0.001) out.push({ code: 'weightsTotal', target: 'categories', values: { total: fmt(total) } })

  if (d.scheme === 'division') {
    if (d.divisions.length === 0) out.push({ code: 'divisionsRequired', target: 'divisions' })
    const floors = new Set<number>()
    for (const b of d.divisions) {
      if (!b.label.trim()) out.push({ code: 'divisionLabelRequired', target: `division:${b.key}` })
      const min = num(b.min)
      if (!(min >= 0 && min <= 100)) out.push({ code: 'divisionMinInvalid', target: `division:${b.key}`, values: { label: b.label.trim() || '?' } })
      else if (floors.has(min)) out.push({ code: 'divisionDuplicate', target: `division:${b.key}`, values: { min: fmt(min) } })
      floors.add(min)
    }
  }
  return out
}

export function weightsTotal(d: Draft): number {
  return d.categories.reduce((n, c) => n + (num(c.weight) || 0), 0)
}

function slug(name: string, taken: Set<string>): string {
  const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'category'
  let id = base
  for (let i = 2; taken.has(id); i += 1) id = `${base}_${i}`
  taken.add(id)
  return id
}

/**
 * What the editor saves. Drop-lowest goes in `dropLowestScores`, the field
 * term grades read. NG keeps the policy's own terminal letter, or adds one.
 */
export function draftToPayload(d: Draft, keepTerminal: SavedPolicy['letterGrades']) {
  const pass = num(d.passMark)
  const taken = new Set(d.categories.map((c) => c.categoryId).filter(Boolean))
  const categories = d.categories.map((c) => ({ ...c, categoryId: c.categoryId || slug(c.name, taken) }))
  const letters = d.letters
    .map((l) => ({ letter: l.letter.trim(), minPercentage: num(l.from), maxPercentage: num(l.to), gpaPoints: num(l.gpa), isPassing: num(l.from) >= pass }))
    .sort((a, b) => b.minPercentage - a.minPercentage)
  return {
    policyName: d.name.trim(),
    description: d.description.trim() || undefined,
    gpaScale: d.gpaScale,
    letterGrades: d.ng ? [...letters, ...(keepTerminal.length > 0 ? keepTerminal : [NG_LETTER])] : letters,
    categoryWeights: categories.map((c) => ({
      categoryId: c.categoryId,
      categoryName: c.name.trim(),
      weight: num(c.weight),
      ...(c.usually ? { defaultAssessmentCategory: c.usually } : {}),
    })),
    dropLowestScores: categories.filter((c) => num(c.dropLowest || '0') > 0).map((c) => ({ categoryId: c.categoryId, count: num(c.dropLowest) })),
    roundingRule: d.rounding,
    minimumPassingGrade: pass,
    isDefault: d.isDefault,
    schemeType: d.scheme,
    ...(d.scheme === 'division'
      ? { divisions: d.divisions.map((b) => ({ label: b.label.trim(), minPercentage: num(b.min) })).sort((a, b) => b.minPercentage - a.minPercentage) }
      : {}),
  }
}

/** The draft as a policy the scale helpers read, for the live ruler and Try a score. */
export function draftAsPolicy(d: Draft): PolicyLike {
  const pass = num(d.passMark)
  return {
    minimumPassingGrade: Number.isFinite(pass) ? pass : null,
    roundingRule: d.rounding,
    letterGrades: d.letters
      .filter((l) => Number.isFinite(num(l.from)) && Number.isFinite(num(l.to)))
      .map((l) => ({ letter: l.letter.trim() || '?', minPercentage: num(l.from), maxPercentage: num(l.to), gpaPoints: num(l.gpa) || 0 })),
  }
}

export interface LetterChange {
  from: number
  to: number
  before: string | null
  after: string | null
}

/** Score ranges (two decimals) whose letter differs between two scales. */
export function letterChanges(before: PolicyLike | null, after: PolicyLike): LetterChange[] {
  const a = letterBands(before)
  const b = letterBands(after)
  const edges = new Set<number>([0, 100.01])
  for (const band of [...a, ...b]) {
    edges.add(Math.round(band.min * 100) / 100)
    edges.add(Math.round((band.max + 0.01) * 100) / 100)
  }
  const points = [...edges].filter((x) => x >= 0 && x <= 100.01).sort((x, y) => x - y)
  const at = (bands: typeof a, p: number) => bands.find((band) => p >= band.min && p <= band.max)?.letter ?? null
  const out: LetterChange[] = []
  for (let i = 0; i < points.length - 1; i += 1) {
    const lo = points[i]
    const hi = Math.round((points[i + 1] - 0.01) * 100) / 100
    if (hi < lo) continue
    const was = at(a, lo)
    const now = at(b, lo)
    if (was === now) continue
    const last = out[out.length - 1]
    if (last && last.before === was && last.after === now && Math.abs(last.to + 0.01 - lo) < 0.001) last.to = hi
    else out.push({ from: lo, to: hi, before: was, after: now })
  }
  return out
}
