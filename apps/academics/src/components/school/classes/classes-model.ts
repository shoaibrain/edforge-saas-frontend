/**
 * The Classes list (design v2 `classes/list`): a class is a grade plus a
 * section, never a flat label. Pure, so each rule is unit-tested.
 *
 * - Names: a grade with several sections says the section ("8 B" in the lead
 *   column, "Grade 8 B" as its name); a grade with one section is called by
 *   the grade ("11" / "Grade 11").
 * - Groups: the first grades that have one class each sit together under one
 *   head ("Kindergarten to Grade 2"), their codes written out; from the first
 *   grade with several sections each grade heads its own sections.
 * - Size against capacity: "nearly full" at 90%.
 */
import type { RowGroup } from '@edforge/ui'
import type { DayState } from '../../../lib/grade-sections'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface ClassRow {
  /** The register classroom a tap opens. */
  id: string
  grade: string
  letter: string
  /** One of the first grades that have one class each: its code is the grade's word, in the smaller face. */
  pre: boolean
  /** The lead column's code: "8 B", "11", "Kindergarten". */
  code: string
  /** The class's name: "Grade 8 B", "Grade 11", "Kindergarten". */
  name: string
  /** The group it sits under: `pre`, a grade code, or `other`. */
  group: string
  teacherId: string | null
  teacherName: string | null
  students: number
  /** One of its classrooms keeps the daily register, where a student sits once. */
  register?: boolean
  capacity: number | null
  room: string | null
  today: DayState
  /** The day is known and nothing is owed: no register, no lesson, or school is closed. */
  noneDue?: boolean
  /** Students recorded as attending, when the day's overview counts them. */
  present?: number
  /** Every classroom of the class (its register and its subjects). */
  classroomIds: readonly string[]
}

const ALIASES: Record<string, string> = { NURSERY: 'NUR', 'LOWER KG': 'LKG', 'UPPER KG': 'UKG', PLAYGROUP: 'PG', KINDERGARTEN: 'K', KG: 'K' }
const ORDER = ['ECD', 'PG', 'NUR', 'PPC', 'PK', 'LKG', 'K', 'UKG']

/** The school's grade code in the descriptor's form: "Kindergarten" → K, "07" → 7. */
export function canonicalGrade(code: string): string {
  const key = code.trim().toUpperCase()
  if (/^\d+$/.test(key)) return String(Number(key))
  return ALIASES[key] ?? key
}

/** The early years in the school's order, then Grade 1 to 12, then anything else. */
export function gradeRank(code: string): number {
  const key = canonicalGrade(code)
  if (/^\d+$/.test(key)) return 100 + Number(key)
  const at = ORDER.indexOf(key)
  return at >= 0 ? at : 1000
}

export function nearlyFull(students: number, capacity: number | null): boolean {
  return !!capacity && capacity > 0 && students <= capacity && students / capacity >= 0.9
}

export function overCapacity(students: number, capacity: number | null): boolean {
  return !!capacity && capacity > 0 && students > capacity
}

const NE_LETTERS = 'कखगघङचछजझञ'

/** The section letter as the reader says it: क, ख, ग in Nepali. */
export function sectionLetter(letter: string, language: string): string {
  const at = letter.length === 1 ? letter.toUpperCase().charCodeAt(0) - 65 : -1
  return /^ne\b/i.test(language) && at >= 0 && at < NE_LETTERS.length ? NE_LETTERS[at]! : letter
}

/** A grade's word: "Grade 7", "Kindergarten"; a school's own label stays as written. */
export function gradeWord(code: string, t: Translate, digits: (s: string) => string): string {
  const key = canonicalGrade(code)
  if (/^\d+$/.test(key)) return t('classes.grade.number', { grade: digits(key) })
  return t(`classes.grade.${key}`, { defaultValue: code })
}

/** The code without "Grade": "7"; a word grade keeps its word ("Kindergarten", "LKG"). */
function gradeShort(code: string, t: Translate, digits: (s: string) => string): string {
  const key = canonicalGrade(code)
  return /^\d+$/.test(key) ? digits(key) : gradeWord(code, t, digits)
}

/**
 * The grades that open the school with one class each ("Kindergarten, Grade 1
 * and Grade 2 are one class each, so they sit together"): the leading run of
 * single-section grades, when it is two grades or more. Empty otherwise.
 */
export function earlyGrades(sectionsPerGrade: ReadonlyMap<string, number>): Set<string> {
  const ordered = [...sectionsPerGrade.keys()].filter(Boolean).sort((a, b) => gradeRank(a) - gradeRank(b) || a.localeCompare(b, undefined, { numeric: true }))
  const run: string[] = []
  for (const g of ordered) {
    if ((sectionsPerGrade.get(g) ?? 0) !== 1) break
    run.push(g)
  }
  return new Set(run.length >= 2 ? run : [])
}

export interface ClassNames {
  code: string
  name: string
}

/** "8 B" / "Grade 8 B" for one of several sections; the grade alone ("11" / "Grade 11") when it is the only one; an early grade by its word. */
export function classNames(grade: string, letter: string, single: boolean, early: boolean, t: Translate, digits: (s: string) => string, language: string): ClassNames {
  if (!grade) return { code: letter, name: letter }
  const word = gradeWord(grade, t, digits)
  if (single || !letter) return { code: early ? word : gradeShort(grade, t, digits), name: word }
  const l = sectionLetter(letter, language)
  return { code: t('classes.section', { grade: gradeShort(grade, t, digits), letter: l }), name: t('classes.section', { grade: word, letter: l }) }
}

/** The rows in their groups' order, each group's sections by letter. */
export function sortClasses(rows: readonly ClassRow[]): ClassRow[] {
  return [...rows].sort(
    (a, b) =>
      (a.group === 'other' ? 1 : 0) - (b.group === 'other' ? 1 : 0) ||
      gradeRank(a.grade) - gradeRank(b.grade) ||
      a.grade.localeCompare(b.grade, undefined, { numeric: true }) ||
      a.letter.localeCompare(b.letter, undefined, { numeric: true }),
  )
}

/**
 * The students in these classes, each counted once: the server's enrolled
 * count, else the rosters when every class keeps a daily register (a student is
 * on one). Rosters of subject classes repeat students, so otherwise unknown.
 */
export function studentsIn(rows: readonly ClassRow[], enrolled: number | undefined): number | undefined {
  return enrolled || (rows.every((r) => r.register) ? rows.reduce((sum, r) => sum + r.students, 0) : undefined)
}

/** A head before each group's first row: "Grade 8 · 3 sections · 72 students · 1 not marked". */
export function classGroups(
  rows: readonly ClassRow[],
  all: readonly ClassRow[],
  t: Translate,
  formatNumber: (n: number) => string,
  digits: (s: string) => string,
  showNotMarked: boolean,
  byGrade?: Record<string, { total: number }>,
): RowGroup[] {
  const out: RowGroup[] = []
  const early = sortClasses(all.filter((x) => x.group === 'pre'))
  rows.forEach((r, at) => {
    if (at > 0 && rows[at - 1]!.group === r.group) return
    const members = all.filter((x) => x.group === r.group)
    const grades = new Set(members.map((x) => canonicalGrade(x.grade)))
    const enrolled = r.group === 'other' ? 0 : Object.entries(byGrade ?? {}).reduce((sum, [code, tally]) => (grades.has(canonicalGrade(code)) ? sum + tally.total : sum), 0)
    const students = studentsIn(members, enrolled)
    const waiting = members.filter((x) => x.today === 'notTaken').length
    const n = (count: number) => ({ count, value: formatNumber(count) })
    const parts = [
      t(r.group === 'pre' ? 'classes.group.classes' : 'classes.group.sections', n(members.length)),
      ...(students !== undefined ? [t('classes.group.students', n(students))] : []),
      ...(showNotMarked && waiting > 0 ? [t('classes.group.notMarked', n(waiting))] : []),
    ]
    const label =
      r.group === 'pre'
        ? t('classes.group.range', { from: gradeWord(early[0]!.grade, t, digits), to: gradeWord(early[early.length - 1]!.grade, t, digits) })
        : r.group === 'other'
          ? t('classes.grade.other')
          : gradeWord(r.grade, t, digits)
    out.push({ at, label, sub: parts.join(' · ') })
  })
  return out
}

/** What each preset keeps. `mismatch` is the classes with a student whose enrolled grade isn't the class's grade. */
export function matchesPreset(row: ClassRow, preset: string | undefined, mismatch: ReadonlySet<string>, noWork: Pick<ReadonlySet<string>, 'has'> = new Set()): boolean {
  if (preset === 'nowork') return noWork.has(row.id)
  if (preset === 'marked') return row.today === 'taken'
  if (preset === 'not') return row.today === 'notTaken'
  if (preset === 'tofix') return !row.teacherName || mismatch.has(row.id)
  return true
}

/** Search (hand-in 22, C-3): the class's name or code, its grade, or its homeroom teacher, anywhere in the word. */
export function matchesSearch(row: ClassRow, q: string | undefined, gradeName: string): boolean {
  const s = q?.trim().toLowerCase()
  if (!s) return true
  return [row.code, row.name, gradeName, row.teacherName ?? ''].some((x) => x.toLowerCase().includes(s))
}
