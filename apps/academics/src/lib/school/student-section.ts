/**
 * Putting a student in a section ("B") across all their subject classrooms.
 * A student sits in one classroom per course; the school's section is the
 * letter its classrooms share ("7B" and "Science 7 B" are both B). Pure: the
 * plan lists each classroom's sibling in the target section, and the profile
 * moves the student classroom by classroom.
 */
import { sectionLetter } from '../grade-sections'

export interface SectionRef {
  sectionId: string
  courseId?: string
  courseName?: string
  sectionNumber: string
  sectionName?: string
  gradeLevel?: string
  isActive?: boolean
  status?: string
  currentEnrollment?: number
  maxEnrollment?: number
}

export type SectionStep =
  | { kind: 'move'; from: SectionRef; to: SectionRef }
  | { kind: 'same'; from: SectionRef }
  | { kind: 'missing'; from: SectionRef }
  | { kind: 'ambiguous'; from: SectionRef; options: SectionRef[] }
  | { kind: 'full'; from: SectionRef; to: SectionRef }

// A section is a short code ("A", "B2", "क"). What is left of a name such as
// "Opt. Math - Grade 9/10 Split" or "World Around Us" is not one.
const SECTION_CODE = /^[\p{L}\p{N}][\p{L}\p{M}\p{N}]{0,3}$/u
// "001" is the classroom's running number, not a section.
const RUNNING_NUMBER = /^0\d*$/

/**
 * The section's letter. Schools name a classroom ("UKG SECTION A", "Class 5 B")
 * and give it a running number ("001"), so the name is read first and the
 * number when the name carries no section code; "section X" always yields X.
 * A running number is never a section.
 */
export const letterOf = (s: Pick<SectionRef, 'sectionNumber' | 'sectionName' | 'gradeLevel' | 'courseName'>): string => {
  for (const id of [s.sectionName?.trim(), s.sectionNumber?.trim()]) {
    if (!id) continue
    const tagged = /\b(?:section|sec)\b[\s.:-]*([\p{L}\p{M}\p{N}]+)/iu.exec(id)
    const letter = tagged ? tagged[1].toUpperCase() : sectionLetter(id, s.gradeLevel ?? '', s.courseName ?? '')
    if (SECTION_CODE.test(letter) && !RUNNING_NUMBER.test(letter)) return letter
  }
  return ''
}

const open = (s: SectionRef) => s.isActive !== false && s.status !== 'closed'

/** The classrooms of the same course and grade, the student's own included. */
function siblingsOf(own: SectionRef, all: readonly SectionRef[]): SectionRef[] {
  if (!own.courseId) return []
  return all.filter((s) => s.courseId === own.courseId && open(s) && (!own.gradeLevel || !s.gradeLevel || s.gradeLevel === own.gradeLevel))
}

/** The letter most of the student's classrooms share; null when none has one. */
export function currentLetter(mine: readonly SectionRef[]): string | null {
  const count = new Map<string, number>()
  for (const s of mine) {
    const l = letterOf(s)
    if (l) count.set(l, (count.get(l) ?? 0) + 1)
  }
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null
}

/** Every letter the student's classrooms carry, in order; more than one means a split. */
export function lettersOf(mine: readonly SectionRef[]): string[] {
  return [...new Set(mine.map(letterOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
}

/** Every letter a sibling of the student's classrooms carries, in order. */
export function targetLetters(mine: readonly SectionRef[], all: readonly SectionRef[]): string[] {
  const letters = new Set<string>()
  for (const own of mine) for (const s of siblingsOf(own, all)) {
    const l = letterOf(s)
    if (l) letters.add(l)
  }
  return [...letters].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
}

export function planSectionChange(mine: readonly SectionRef[], all: readonly SectionRef[], letter: string): SectionStep[] {
  return mine.map((from): SectionStep => {
    const matches = siblingsOf(from, all).filter((s) => letterOf(s) === letter)
    if (matches.some((s) => s.sectionId === from.sectionId)) return { kind: 'same', from }
    if (matches.length === 0) return { kind: 'missing', from }
    if (matches.length > 1) return { kind: 'ambiguous', from, options: matches }
    const to = matches[0]
    if (to.maxEnrollment !== undefined && (to.currentEnrollment ?? 0) >= to.maxEnrollment) return { kind: 'full', from, to }
    return { kind: 'move', from, to }
  })
}
