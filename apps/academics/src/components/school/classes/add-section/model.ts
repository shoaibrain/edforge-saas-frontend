/**
 * What Add a section offers, from the year's classes: the grades that have a
 * class to copy, the letters each grade uses, and the class the new one copies.
 * The server copies by the letter it reads from a classroom's identifier
 * (`sectionLetter` with no grade display names), so the same reading is sent.
 */
import { sectionLetter, type ClassroomRow, type GradeSection } from '../../../../lib/grade-sections'
import { gradeRank } from '../classes-model'

/** The server's rule for a letter (POST /academics/sections?mode=add-class). */
const LETTER = /^[\p{L}\p{N}]+( [\p{L}\p{N}]+)*$/u
const LETTER_MAX = 10
export const SEATS_MAX = 500

interface SectionClass {
  letter: string
  /** The letter as the server reads it from the classroom, which `copyFromSectionLetter` names. */
  copyLetter: string
  students: number
  capacity: number | null
  subjects: string[]
}

export interface GradeChoice {
  grade: string
  /** Every letter the grade already uses, as shown. */
  taken: string[]
  /** The classes a new one can copy, by letter. */
  classes: SectionClass[]
}

type Row = ClassroomRow & { capacity?: number | null }

export function gradeChoices(sections: readonly GradeSection[], rows: readonly Row[]): GradeChoice[] {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const grades = new Map<string, GradeChoice>()
  for (const s of sections) {
    if (!s.grade) continue
    const choice = grades.get(s.grade) ?? { grade: s.grade, taken: [], classes: [] }
    grades.set(s.grade, choice)
    if (!s.letter) continue
    choice.taken.push(s.letter)
    const own = s.classroomIds.map((id) => byId.get(id)).filter((r): r is Row => !!r)
    const copyLetter = own.map((r) => sectionLetter(r.identifier, s.grade, r.subject)).find((l) => l.length <= LETTER_MAX && LETTER.test(l))
    if (!copyLetter) continue
    const open = byId.get(s.openId)
    choice.classes.push({
      letter: s.letter,
      copyLetter,
      students: s.students,
      capacity: open?.capacity ?? null,
      subjects: [...new Set(own.map((r) => r.subject).filter(Boolean))],
    })
  }
  const byLetter = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true })
  return [...grades.values()]
    .filter((g) => g.classes.length > 0)
    .map((g) => ({ ...g, taken: [...g.taken].sort(byLetter), classes: [...g.classes].sort((a, b) => byLetter(a.letter, b.letter)) }))
    .sort((a, b) => gradeRank(a.grade) - gradeRank(b.grade))
}

/** The grade whose classes are fullest, the one most likely to need another section. */
export function fullestGrade(choices: readonly GradeChoice[]): string {
  const fill = (g: GradeChoice) => Math.max(...g.classes.map((c) => (c.capacity ? c.students / c.capacity : 0)))
  return choices.reduce((best, g) => (fill(g) > fill(best) ? g : best), choices[0]!)?.grade ?? ''
}

/** The letter after the last one in use, for single Latin letters; '' when the school names sections another way. */
export function nextLetter(taken: readonly string[]): string {
  if (!taken.length || !taken.every((l) => /^[A-Z]$/.test(l))) return ''
  const last = Math.max(...taken.map((l) => l.charCodeAt(0)))
  return last < 90 ? String.fromCharCode(last + 1) : ''
}

export type LetterIssue = 'missing' | 'taken' | 'invalid' | null

export function letterIssue(value: string, taken: readonly string[]): LetterIssue {
  const letter = value.trim().toUpperCase()
  if (!letter) return 'missing'
  if (letter.length > LETTER_MAX || !LETTER.test(letter)) return 'invalid'
  return taken.includes(letter) ? 'taken' : null
}

export function seatsValue(value: string): number | null {
  const n = Number(value.trim())
  return /^\d+$/.test(value.trim()) && n >= 1 && n <= SEATS_MAX ? n : null
}
