/**
 * The admission form model (AC-05), pure so the page and its tests share it:
 * the draft, the five steps in the order the office meets a family (family by
 * the guardian's mobile, child, class and section, services and money,
 * papers), what each step still needs, the one thing blocking Admit, and the
 * one-call admission body.
 */
import type { CreateStudentDto } from '@aibrains/shared-types'
import type { AdmissionBody, AdmissionEnrollment, AdmissionFamily, FamilySearchItem } from '../../types/wave1'
import { gradeNumber } from './curriculum'
import { statusGroup } from './students'

export type Joining = 'new' | 'transfer_in'
export type Residency = 'day_scholar' | 'boarder'
export type Gender = 'male' | 'female' | 'other'
export type StepKey = 'family' | 'child' | 'class' | 'services' | 'papers'

export const STEPS: readonly StepKey[] = ['family', 'child', 'class', 'services', 'papers']

export const RELATIONSHIPS = ['mother', 'father', 'guardian', 'grandparent', 'aunt', 'uncle', 'elder_sibling', 'local_guardian', 'other'] as const
export type Relationship = (typeof RELATIONSHIPS)[number]

/** The guardian on a family that already has a child here, as the family search returns them. */
export interface FamilyMatch {
  familyId: string | null
  guardian: { firstName: string; lastName: string; relationship: string; phone: string | null }
  /** The child whose record carries the same mobile. */
  sibling: { studentId: string; firstName: string; lastName: string; gradeLevel: string | null }
  otherChildren: number
}

export interface AdmissionDraft {
  guardianPhone: string
  /** The office's answer to a match on the mobile; null until someone answers. */
  familyAnswer: 'link' | 'different' | null
  /** The guardian of a new family. */
  guardianName: string
  guardianRelationship: Relationship | ''
  fatherName: string
  motherName: string
  firstName: string
  lastName: string
  gender: Gender | ''
  dateOfBirth: string
  emis: string
  joining: Joining | ''
  previousSchool: string
  lastGradePassed: string
  gradeLevel: string
  sectionId: string | null
  residency: Residency | ''
  /** Why the child is not the student the duplicate check found. */
  duplicateReason: 'twin' | 'same_name' | null
}

export function emptyDraft(): AdmissionDraft {
  return {
    guardianPhone: '',
    familyAnswer: null,
    guardianName: '',
    guardianRelationship: '',
    fatherName: '',
    motherName: '',
    firstName: '',
    lastName: '',
    gender: '',
    dateOfBirth: '',
    emis: '',
    joining: '',
    previousSchool: '',
    lastGradePassed: '',
    gradeLevel: '',
    sectionId: null,
    residency: '',
    duplicateReason: null,
  }
}

// ---------------------------------------------------------------------------
// The guardian's mobile
// ---------------------------------------------------------------------------

export const phoneDigits = (phone: string) => phone.replace(/\D/g, '')

/** Long enough to look up: a Nepal mobile is 10 digits, a landline 7 or more. */
export const phoneSearchable = (phone: string) => phoneDigits(phone).length >= 7

/**
 * The family whose guardian has this exact mobile. Only a phone match counts:
 * a family is never matched on a surname or a name alone.
 */
export function familyByPhone(items: readonly FamilySearchItem[], phone: string): FamilyMatch | null {
  const want = phoneDigits(phone)
  if (want.length < 7) return null
  const same = (p: string | undefined) => !!p && phoneDigits(p).endsWith(want.slice(-10)) && phoneDigits(p).length >= 7
  for (const item of items) {
    if (!item.matchedOn.includes('guardian_phone')) continue
    const guardian = item.guardians.find((g) => !g.contactMasked && same(g.phone))
    if (!guardian) continue
    const live = item.children.filter((c) => statusGroup(c.status) !== 'left')
    const link = guardian.students.find((s) => live.some((c) => c.studentId === s.studentId)) ?? guardian.students[0]
    const child = live.find((c) => c.studentId === link?.studentId) ?? live[0]
    if (!child || !link) continue
    return {
      familyId: item.family?.id ?? null,
      guardian: { firstName: guardian.firstName, lastName: guardian.lastName, relationship: link.relationship, phone: guardian.phone ?? null },
      sibling: { studentId: child.studentId, firstName: child.firstName, lastName: child.lastName, gradeLevel: child.gradeLevel ?? null },
      otherChildren: Math.max(0, live.length - 1),
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Ages and grades
// ---------------------------------------------------------------------------

const PRE_AGES: Record<string, [number, number]> = {
  PG: [2, 3], NUR: [3, 4], NURSERY: [3, 4], ECD: [3, 4], LKG: [4, 5], PPC: [4, 5], PK: [4, 5], UKG: [5, 6], K: [5, 6], KG: [5, 6],
}

/** The usual age range for a grade: Grade N is N+4 to N+6. Null when the code is unknown. */
export function usualAges(grade: string): [number, number] | null {
  const key = grade.trim().toUpperCase()
  if (PRE_AGES[key]) return PRE_AGES[key]
  const n = gradeNumber(key)
  return n === null ? null : [n + 4, n + 6]
}

export function ageFits(age: number | null, grade: string): boolean | null {
  const r = usualAges(grade)
  if (age === null || !r) return null
  return age >= r[0] && age <= r[1]
}

/** The grade after the last one passed, in the school's own order; empty when it is the last or unknown. */
export function nextGrade(lastPassed: string, grades: readonly string[]): string {
  const at = grades.indexOf(lastPassed)
  return at >= 0 && at + 1 < grades.length ? grades[at + 1] : ''
}

// ---------------------------------------------------------------------------
// Duplicates from the server check
// ---------------------------------------------------------------------------

export interface ServerDuplicate {
  studentId: string
  firstName: string
  lastName: string
  dateOfBirth: string
  status?: string
}

/** Matches that still need an answer: none once a reason is given. */
export function openDuplicates(matches: readonly ServerDuplicate[], draft: Pick<AdmissionDraft, 'duplicateReason'>): ServerDuplicate[] {
  return draft.duplicateReason ? [] : [...matches]
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

/** EMIS is optional; when given it is exactly 16 digits (leading zeros kept). */
export function emisProblem(emis: string): 'digits' | null {
  const v = emis.replace(/[\s-]/g, '')
  if (!v) return null
  return /^\d{16}$/.test(v) ? null : 'digits'
}

export type Need =
  | 'phone'
  | 'familyAnswer'
  | 'guardianName'
  | 'guardianRelationship'
  | 'firstName'
  | 'lastName'
  | 'gender'
  | 'dateOfBirth'
  | 'emis'
  | 'joining'
  | 'duplicate'
  | 'grade'
  | 'section'
  | 'seats'
  | 'residency'

export interface StepContext {
  /** The family search: a match, none, still looking, or it failed (then the office goes on as a new family). */
  match: FamilyMatch | null
  lookup: 'idle' | 'looking' | 'done' | 'failed'
  duplicates: readonly ServerDuplicate[]
  /** Open register classes of the chosen grade; null while they load or when they could not be read. */
  sections: readonly { sectionId: string; full: boolean }[] | null
  sectionsFailed: boolean
}

/** What a step still needs, in the order the office fills it. */
export function stepNeeds(step: StepKey, d: AdmissionDraft, ctx: StepContext): Need[] {
  const out: Need[] = []
  switch (step) {
    case 'family': {
      if (!phoneSearchable(d.guardianPhone)) return ['phone']
      if (ctx.lookup === 'looking' || ctx.lookup === 'idle') return ['phone']
      const linked = !!ctx.match && d.familyAnswer === 'link'
      if (ctx.match && !d.familyAnswer) out.push('familyAnswer')
      if (!linked && !(ctx.match && !d.familyAnswer)) {
        if (d.guardianName.trim().split(/\s+/).length < 2) out.push('guardianName')
        if (!d.guardianRelationship) out.push('guardianRelationship')
      }
      return out
    }
    case 'child':
      if (d.firstName.trim().length < 2) out.push('firstName')
      if (d.lastName.trim().length < 2) out.push('lastName')
      if (!d.gender) out.push('gender')
      if (!d.dateOfBirth) out.push('dateOfBirth')
      if (emisProblem(d.emis)) out.push('emis')
      if (!d.joining) out.push('joining')
      if (openDuplicates(ctx.duplicates, d).length > 0) out.push('duplicate')
      return out
    case 'class':
      if (!d.gradeLevel) return ['grade']
      if (ctx.sectionsFailed) return ['seats']
      if (ctx.sections === null) return ['section']
      if (ctx.sections.some((s) => !s.full) && !d.sectionId) out.push('section')
      return out
    case 'services':
      return d.residency ? [] : ['residency']
    case 'papers':
      return []
  }
}

export function stepDone(step: StepKey, d: AdmissionDraft, ctx: StepContext): boolean {
  return stepNeeds(step, d, ctx).length === 0
}

/** The first step with something missing, else null: what the commit row names. */
export function firstOpenStep(d: AdmissionDraft, ctx: StepContext): { step: StepKey; need: Need } | null {
  for (const step of STEPS) {
    const need = stepNeeds(step, d, ctx)[0]
    if (need) return { step, need }
  }
  return null
}

// ---------------------------------------------------------------------------
// The admission body
// ---------------------------------------------------------------------------

/** "Mina Thapa" → first and last; one word is both (the API needs each). */
export function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean)
  if (parts.length < 2) return { firstName: parts[0] ?? '', lastName: parts[0] ?? '' }
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1] }
}

export interface AdmissionInput {
  draft: AdmissionDraft
  schoolId: string
  /** The school's today: the enrollment date. */
  today: string
  match: FamilyMatch | null
  gradeDescriptor?: string
  /** The person admitted although the duplicate check found a likely match. */
  confirmNewStudent?: boolean
}

function guardianOf(d: AdmissionDraft, match: FamilyMatch | null) {
  const phone = phoneDigits(d.guardianPhone)
  const linked = match && d.familyAnswer === 'link'
  const name = linked ? { firstName: match.guardian.firstName, lastName: match.guardian.lastName } : splitName(d.guardianName)
  const relationship = linked ? match.guardian.relationship : d.guardianRelationship || 'guardian'
  return { ...name, relationship, phone, phoneType: 'mobile', isPrimary: true, canPickup: true, hasPortalAccess: false }
}

/** The new student: guardian, parents' names, residency and EMIS on the record itself. */
export function studentBody({ draft: d, schoolId, match }: Pick<AdmissionInput, 'draft' | 'schoolId' | 'match'>): CreateStudentDto {
  const body: Record<string, unknown> = {
    firstName: d.firstName.trim(),
    lastName: d.lastName.trim(),
    dateOfBirth: d.dateOfBirth,
    gender: d.gender,
    schoolId,
    currentGradeLevel: d.gradeLevel,
    guardians: [guardianOf(d, match)],
  }
  if (d.fatherName.trim()) body.fatherName = d.fatherName.trim()
  if (d.motherName.trim()) body.motherName = d.motherName.trim()
  if (d.residency) body.residency = d.residency
  const emis = d.emis.replace(/[\s-]/g, '')
  if (emis && !emisProblem(emis)) body.emisStudentId = emis
  if (d.joining === 'transfer_in') {
    body.isTransferred = true
    if (d.previousSchool.trim()) body.previousSchool = d.previousSchool.trim()
  }
  if (d.duplicateReason) body.notes = d.duplicateReason === 'twin' ? 'Duplicate check: a twin of a current student.' : 'Duplicate check: same name as another student, a different child.'
  return body as unknown as CreateStudentDto
}

/** The year's enrollment, with the chosen class and the last grade passed in their own fields. */
function enrollmentBody(d: AdmissionDraft, today: string, gradeDescriptor?: string): AdmissionEnrollment {
  const body: Record<string, unknown> = {
    gradeLevel: d.gradeLevel,
    enrollmentType: d.joining === 'transfer_in' ? 'transfer' : 'new',
    enrollmentDate: today,
    primarySchool: true,
    fullTimeEquivalency: 1,
    repeatGradeIndicator: false,
  }
  if (d.sectionId) body.sectionId = d.sectionId
  if (gradeDescriptor) body.entryGradeLevelDescriptor = gradeDescriptor
  if (d.joining === 'transfer_in') {
    if (d.previousSchool.trim()) body.previousSchoolName = d.previousSchool.trim()
    if (d.lastGradePassed) body.lastGradePassed = d.lastGradePassed
  }
  return body as unknown as AdmissionEnrollment
}

/** Linking joins the sibling's family, or starts one for both children when they are in none yet. */
function familyBody(d: AdmissionDraft, match: FamilyMatch | null, familyName: string): AdmissionFamily | undefined {
  if (!match || d.familyAnswer !== 'link') return undefined
  if (match.familyId) return { familyId: match.familyId }
  const g = match.guardian
  return { create: { name: familyName, primaryContact: { name: `${g.firstName} ${g.lastName}`.trim(), ...(g.phone ? { phone: phoneDigits(g.phone).slice(0, 20) } : {}) } } }
}

/** The one-call admission body; the caller adds `requestId`. */
export function admissionBody(input: AdmissionInput, familyName: string): AdmissionBody {
  const family = familyBody(input.draft, input.match, familyName)
  return {
    student: studentBody(input),
    enrollment: enrollmentBody(input.draft, input.today, input.gradeDescriptor),
    ...(family && { family }),
    ...((input.confirmNewStudent || input.draft.duplicateReason) && { confirmNewStudent: true }),
  }
}

/** Save for later: the child's record without a year's enrollment, finished later from the record. */
export function canSaveForLater(d: AdmissionDraft): boolean {
  return d.firstName.trim().length >= 2 && d.lastName.trim().length >= 2 && !!d.dateOfBirth && !!d.gender && !!d.gradeLevel
}
