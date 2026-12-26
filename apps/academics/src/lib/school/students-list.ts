import type { SchoolRole, UserIdentity } from '@edforge/types'
import { sectionLetter } from '../grade-sections'
import { noGuardianPhone, statusGroup, type StudentLike } from './students'

export type StudentsPersona = 'admin' | 'principal' | 'vice-principal' | 'teacher' | 'counselor' | 'nurse' | 'accountant' | 'staff'

const ROLE_PERSONA: ReadonlyArray<readonly [SchoolRole, StudentsPersona]> = [
  ['Principal', 'principal'],
  ['VicePrincipal', 'vice-principal'],
  ['Teacher', 'teacher'],
  ['Counselor', 'counselor'],
  ['Nurse', 'nurse'],
  ['Accountant', 'accountant'],
  ['Staff', 'staff'],
]

/** The sheet a reader gets; null for a parent, a student, or someone with no role at the school. */
export function studentsPersona(user: Pick<UserIdentity, 'globalRole' | 'assignments' | 'schoolRoles'> | null | undefined, schoolId: string | null | undefined): StudentsPersona | null {
  if (!user) return null
  if (user.globalRole === 'TenantAdmin') return 'admin'
  if (!schoolId) return null
  const roles = new Set<SchoolRole>([...(user.assignments?.[schoolId] ? [user.assignments[schoolId]] : []), ...(user.schoolRoles?.[schoolId] ?? [])])
  return ROLE_PERSONA.find(([role]) => roles.has(role))?.[1] ?? null
}

/** What a reader's sheet shows. A parent's phone is masked unless they are a leader or the office (D-19). */
export function personaSees(persona: StudentsPersona): { fullPhone: boolean; bulk: boolean } {
  return {
    fullPhone: isLeader(persona) || persona === 'staff',
    bulk: isLeader(persona),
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

/**
 * The one entry date most of a school's records share, or null. It is the day the roll was entered (an import
 * or a year's rollover), not anyone's joining day: the list read can't tell those from an admission.
 */
export function rollEntryDay(days: readonly (string | undefined)[]): string | null {
  if (days.length < 20) return null
  const counts = new Map<string, number>()
  for (const day of days) if (day) counts.set(day, (counts.get(day) ?? 0) + 1)
  for (const [day, n] of counts) if (n * 2 > days.length) return day
  return null
}

/** How this year's enrollment began (edforge #2587, behind `acadStudentEntrySource`); not in shared-types yet. */
export type EntrySource = 'admission' | 'transfer' | 'import'

/**
 * The day a student joined after the year's first day, or null. An imported record was already at the school. Where the
 * read doesn't say how the enrollment began, the day most records share stands for the roll being entered.
 */
export function joinedDay(entered: string | undefined, source: EntrySource | undefined, yearStart: string, rollDay: string | null): string | null {
  if (!yearStart || !entered || entered <= yearStart) return null
  const atSchoolBefore = source ? source === 'import' : entered === rollDay
  return atSchoolBefore ? null : entered
}

export type StudentsPreset = 'review' | 'new' | 'left' | 'today' | 'absent' | 'tofix'

/** Leaders: the admin, the principal and the vice principal. They select, move, export and fix. */
export function isLeader(persona: StudentsPersona): boolean {
  return persona === 'admin' || persona === 'principal' || persona === 'vice-principal'
}

/** Absent today, with a call on each row, is the admin's and the principal's. */
export function callsAbsent(persona: StudentsPersona): boolean {
  return persona === 'admin' || persona === 'principal'
}

/** A parent's phone in full for leaders and the office; anyone else sees "(970) •••-0123". */
export function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, '')
  if (d.length < 7) return phone
  const last = d.slice(-4)
  const area = d.length >= 10 ? d.slice(-10, -7) : ''
  return area ? `(${area}) •••-${last}` : `•••-${last}`
}

export interface PresetRow {
  status: string
  review: readonly ReviewReason[]
  leftThisYear: boolean | null
  attendance: TermAttendance | null
  joined: string | null
  duplicate: boolean
  /** Out today; unset for a reader who doesn't get the Absent today preset. */
  out?: boolean
}

/** Does a row belong to a preset. `leftThisYear` is null while the year's exits are unknown. */
export function inPreset(row: PresetRow, preset: StudentsPreset): boolean {
  switch (preset) {
    case 'review':
      return row.review.some((r) => r !== 'duplicate')
    case 'new':
      return row.joined !== null && statusGroup(row.status) !== 'left'
    case 'left':
      return statusGroup(row.status) === 'left' && row.leftThisYear === true
    case 'today':
      return !!row.out
    case 'absent':
      return statusGroup(row.status) === 'active' && (row.attendance?.missed ?? 0) >= ABSENT_DAYS_ALERT
    case 'tofix':
      return row.duplicate
  }
}
