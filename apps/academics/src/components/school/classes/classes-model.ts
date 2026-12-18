/**
 * The Classes list (AC-07, sheet S-2): a class is a grade plus a section,
 * never a flat label. Pure, so each rule is unit-tested.
 *
 * - Names: a grade with several sections says the section ("7 B"); one with
 *   a single section is called by the grade ("Grade 9", "LKG"). The lead
 *   column shows the code ("9" under the "Grade 9" heading).
 * - Groups: Nursery, LKG and UKG sit together under Pre-primary; from Grade 1
 *   each grade heads its sections with a count line.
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
  pre: boolean
  /** The lead column's code: "7 B", "9", "LKG". */
  code: string
  /** The class's name: "7 B", "Grade 9", "LKG". */
  name: string
  /** The group it sits under: `pre`, a grade code, or `other`. */
  group: string
  teacherId: string | null
  teacherName: string | null
  students: number
  capacity: number | null
  room: string | null
  today: DayState
  /** Students recorded as attending, when the day's overview counts them. */
  present?: number
  /** Every classroom of the class (its register and its subjects). */
  classroomIds: readonly string[]
}

const ALIASES: Record<string, string> = { NURSERY: 'NUR', 'LOWER KG': 'LKG', 'UPPER KG': 'UKG', PLAYGROUP: 'PG', KINDERGARTEN: 'K' }
const ORDER = ['ECD', 'PG', 'NUR', 'PPC', 'PK', 'LKG', 'K', 'KG', 'UKG']
const PRE = new Set(ORDER)

/** The school's grade code in the descriptor's form: "Nursery" → NUR, "7" → 7. */
export function canonicalGrade(code: string): string {
  const key = code.trim().toUpperCase()
  return ALIASES[key] ?? key
}

export function isPrePrimaryGrade(code: string): boolean {
  return PRE.has(canonicalGrade(code))
}

/** Pre-primary in the school's order, then Grade 1 to 12, then anything else. */
export function gradeRank(code: string): number {
  const key = canonicalGrade(code)
  if (/^\d+$/.test(key)) return 100 + Number(key)
  const at = ORDER.indexOf(key)
  return at >= 0 ? at : 1000
}

export function nearlyFull(students: number, capacity: number | null): boolean {
  return !!capacity && capacity > 0 && students / capacity >= 0.9
}

const NE_LETTERS = 'कखगघङचछजझञ'

/** The section letter as the reader says it: क, ख, ग in Nepali. */
export function sectionLetter(letter: string, language: string): string {
  const at = letter.length === 1 ? letter.toUpperCase().charCodeAt(0) - 65 : -1
  return /^ne\b/i.test(language) && at >= 0 && at < NE_LETTERS.length ? NE_LETTERS[at]! : letter
}

/** A grade's word: "Grade 7", "LKG", "Nursery"; a school's own label stays as written. */
export function gradeWord(code: string, t: Translate, digits: (s: string) => string): string {
  const key = canonicalGrade(code)
  if (/^\d+$/.test(key)) return t('classes.grade.number', { grade: digits(String(Number(key))) })
  return t(`classes.grade.${key}`, { defaultValue: code })
}

/** The code without "Grade": "7", "LKG". */
function gradeShort(code: string, t: Translate, digits: (s: string) => string): string {
  const key = canonicalGrade(code)
  return /^\d+$/.test(key) ? digits(String(Number(key))) : gradeWord(code, t, digits)
}

export interface ClassNames {
  code: string
  name: string
}

/** "7 B" for one of several sections; the grade alone ("9" / "Grade 9", "LKG") when it is the only one. */
export function classNames(grade: string, letter: string, single: boolean, t: Translate, digits: (s: string) => string, language: string): ClassNames {
  if (!grade) return { code: letter, name: letter }
  const short = gradeShort(grade, t, digits)
  if (single || !letter) return { code: short, name: gradeWord(grade, t, digits) }
  const both = t('classes.section', { grade: short, letter: sectionLetter(letter, language) })
  return { code: both, name: both }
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

/** A head before each group's first row: "Grade 4 · 2 sections · 53 students · 1 not marked". */
export function classGroups(
  rows: readonly ClassRow[],
  all: readonly ClassRow[],
  t: Translate,
  formatNumber: (n: number) => string,
  digits: (s: string) => string,
  showNotMarked: boolean,
): RowGroup[] {
  const out: RowGroup[] = []
  rows.forEach((r, at) => {
    if (at > 0 && rows[at - 1]!.group === r.group) return
    const members = all.filter((x) => x.group === r.group)
    const students = members.reduce((sum, x) => sum + x.students, 0)
    const waiting = members.filter((x) => x.today === 'notTaken').length
    const n = (count: number) => ({ count, value: formatNumber(count) })
    const parts = [
      t(r.group === 'pre' ? 'classes.group.classes' : 'classes.group.sections', n(members.length)),
      t('classes.group.students', n(students)),
      ...(showNotMarked && waiting > 0 ? [t('classes.group.notMarked', n(waiting))] : []),
    ]
    const label = r.group === 'pre' ? t('classes.group.prePrimary') : r.group === 'other' ? t('classes.grade.other') : gradeWord(r.grade, t, digits)
    out.push({ at, label, sub: parts.join(' · ') })
  })
  return out
}
