import type { SchoolRole, UserIdentity } from '@edforge/types'
import { sectionLetter } from '../grade-sections'
import { noGuardianPhone, statusGroup, type StudentLike } from './students'

export type StudentsPersona = 'admin' | 'principal' | 'vice-principal' | 'teacher' | 'counselor' | 'nurse' | 'accountant' | 'librarian'

const ROLE_PERSONA: ReadonlyArray<readonly [SchoolRole, StudentsPersona]> = [
  ['Principal', 'principal'],
  ['VicePrincipal', 'vice-principal'],
  ['Teacher', 'teacher'],
  ['Counselor', 'counselor'],
  ['Nurse', 'nurse'],
  ['Accountant', 'accountant'],
  ['Staff', 'librarian'],
]

/** The sheet a reader gets; null for a parent, a student, or someone with no role at the school. */
export function studentsPersona(user: Pick<UserIdentity, 'globalRole' | 'assignments' | 'schoolRoles'> | null | undefined, schoolId: string | null | undefined): StudentsPersona | null {
  if (!user) return null
  if (user.globalRole === 'TenantAdmin') return 'admin'
  if (!schoolId) return null
  const roles = new Set<SchoolRole>([...(user.assignments?.[schoolId] ? [user.assignments[schoolId]] : []), ...(user.schoolRoles?.[schoolId] ?? [])])
  return ROLE_PERSONA.find(([role]) => roles.has(role))?.[1] ?? null
}

export function personaSees(persona: StudentsPersona): { attendance: boolean; guardian: boolean; bulk: boolean } {
  return {
    attendance: persona === 'admin' || persona === 'principal' || persona === 'vice-principal' || persona === 'teacher' || persona === 'counselor',
    guardian: persona === 'admin' || persona === 'principal' || persona === 'teacher' || persona === 'accountant',
    bulk: persona !== 'nurse' && persona !== 'librarian',
  }
}

export interface ClassSection {
  sectionId: string
  grade: string
  /** The section's letter within its grade ("B"); '' for a grade's only section. */
  letter: string
  register: boolean
  capacity?: number
  enrolled?: number
}

export function classSections(
  sections: readonly { sectionId: string; gradeLevel?: string; sectionName?: string; sectionNumber?: string; keepsDailyRegister?: boolean; maxEnrollment?: number; currentEnrollment?: number }[],
  gradeNames: (grade: string) => readonly string[] = () => [],
): Map<string, ClassSection> {
  const out = new Map<string, ClassSection>()
  for (const s of sections) {
    const grade = s.gradeLevel ?? ''
    out.set(s.sectionId, {
      sectionId: s.sectionId,
      grade,
      letter: grade ? sectionLetter(s.sectionName || s.sectionNumber || '', grade, '', gradeNames(grade)) : '',
      register: s.keepsDailyRegister !== false,
      capacity: s.maxEnrollment,
      enrolled: s.currentEnrollment,
    })
  }
  return out
}

export function sectionsPerGrade(sections: Iterable<ClassSection>): Map<string, number> {
  const letters = new Map<string, Set<string>>()
  for (const s of sections) {
    if (!s.grade) continue
    const set = letters.get(s.grade) ?? new Set<string>()
    set.add(s.letter)
    letters.set(s.grade, set)
  }
  return new Map([...letters].map(([g, set]) => [g, set.size]))
}

/** The student's own class: their register section in their grade, else any section in it, else their first. */
export function registerSectionOf(sectionIds: readonly string[], grade: string, sections: ReadonlyMap<string, ClassSection>): ClassSection | null {
  const known = sectionIds.map((id) => sections.get(id)).filter((s): s is ClassSection => !!s)
  return known.find((s) => s.grade === grade && s.register) ?? known.find((s) => s.grade === grade) ?? known[0] ?? null
}

/** "7 B" where the grade has several sections; the grade's name ("Grade 9", "LKG") where it has one, or no section is known. */
export function classCode(
  grade: string,
  section: Pick<ClassSection, 'letter'> | null,
  perGrade: ReadonlyMap<string, number>,
  words: { gradeName: (grade: string) => string; short: (grade: string) => string; section: (grade: string, letter: string) => string },
): string {
  if (section?.letter && (perGrade.get(grade) ?? 0) > 1) return words.section(words.short(grade), section.letter)
  return words.gradeName(grade)
}

export interface TermAttendance {
  /** Attended ÷ recorded days, 0–100; null when nothing is recorded. */
  rate: number | null
  /** Recorded days not attended, one decimal. */
  missed: number
}

export function termAttendance(ar: { rate?: number | null; markedRate?: number | null; presentDays?: number; recordedDays?: number } | null | undefined): TermAttendance | null {
  if (!ar) return null
  const headline = ar.markedRate !== undefined ? ar.markedRate : ar.rate
  const recorded = ar.recordedDays ?? 0
  const present = ar.presentDays ?? 0
  return { rate: headline === null || headline === undefined ? null : Math.min(100, headline), missed: Math.max(0, Math.round((recorded - present) * 10) / 10) }
}

const ABSENT_DAYS_ALERT = 5

export type ReviewReason = 'no_classroom' | 'no_phone' | 'duplicate'

/** Why a live record needs looking at, from what the server reports. */
export function reviewReasons(s: StudentLike, ctx: { hasClass: boolean | null; duplicate: boolean }): ReviewReason[] {
  const out: ReviewReason[] = []
  const live = statusGroup(s.status) === 'active' || statusGroup(s.status) === 'pending'
  if (!live) return out
  if (ctx.hasClass === false && statusGroup(s.status) === 'active') out.push('no_classroom')
  if (noGuardianPhone(s) === true) out.push('no_phone')
  if (ctx.duplicate) out.push('duplicate')
  return out
}

export type StudentsPreset = 'active' | 'review' | 'left' | 'absent'

/** Does a row belong to a preset. `leftThisYear` is null while the year's exits are unknown. */
export function inPreset(
  row: { status: string; review: readonly ReviewReason[]; leftThisYear: boolean | null; attendance: TermAttendance | null },
  preset: StudentsPreset,
): boolean {
  switch (preset) {
    case 'active':
      return statusGroup(row.status) === 'active' && row.review.length === 0
    case 'review':
      return row.review.length > 0
    case 'left':
      return statusGroup(row.status) === 'left' && row.leftThisYear === true
    case 'absent':
      return statusGroup(row.status) === 'active' && (row.attendance?.missed ?? 0) >= ABSENT_DAYS_ALERT
  }
}
