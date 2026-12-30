/**
 * Admission rules for the Add student page: the draft, the live checks (what
 * blocks Admit and what only informs), the usual age for a grade, family
 * search over the loaded roster, and the create-student, enrollment and
 * one-call admission bodies. Pure, so the page and tests share one
 * implementation.
 */
import type { CreateStudentDto } from '@aibrains/shared-types'
import type { AdmissionBody, AdmissionEnrollment, AdmissionFamily, SharedContactMember } from '../../types/wave1'
import { gradeNumber } from './curriculum'
import { ageOn, normalizeName, statusGroup, type FamilyRef, type GuardianLike, type StudentLike } from './students'

export type Joined = 'new' | 'returning' | 'transfer_in'
export type Stay = 'day' | 'boarder'
export type Gender = 'male' | 'female' | 'other'

export interface GuardianDraft {
  firstName: string
  lastName: string
  relationship: string
  phone: string
  isPrimary: boolean
  canPickup: boolean
  /** Sent once the backend has the field (shoaibrain/edforge#1261). */
  isLegalGuardian?: boolean
  isLocalGuardian?: boolean
  isEmergencyContact?: boolean
  contactRestricted?: boolean
  /** Carried over from a sibling's record. */
  fromFamily?: boolean
  /** Carried over without a phone, so the page asks for one. */
  askPhone?: boolean
  include: boolean
}

export interface AdmissionDraft {
  firstName: string
  lastName: string
  otherNames: string
  gender: Gender | ''
  dateOfBirth: string
  reportingId: string
  fatherName: string
  motherName: string
  motherTongue: string
  ethnicity: string
  disability: string
  familyMode: 'join' | 'new'
  /** A sibling already in the school whose family the child joins. */
  siblingId: string | null
  guardians: GuardianDraft[]
  copyAddress: boolean
  gradeLevel: string
  startDate: string
  joinedAs: Joined
  previousSchool: string
  lastGradePassed: string
  stay: Stay
  /** The parents of a new family the office said may collect the child. */
  collects: string[]
  /** Why the child is not the student the duplicate check found (twin, same name). */
  duplicateReason: 'twin' | 'same_name' | null
  allergies: string
  conditions: string
  medicines: string
  bloodType: string
}

export function emptyGuardian(relationship = 'father'): GuardianDraft {
  return { firstName: '', lastName: '', relationship, phone: '', isPrimary: false, canPickup: false, include: true }
}

export function emptyDraft(today: string): AdmissionDraft {
  return {
    firstName: '',
    lastName: '',
    otherNames: '',
    gender: '',
    dateOfBirth: '',
    reportingId: '',
    fatherName: '',
    motherName: '',
    motherTongue: '',
    ethnicity: '',
    disability: '',
    familyMode: 'join',
    siblingId: null,
    guardians: [{ ...emptyGuardian('father'), isPrimary: true }],
    copyAddress: true,
    gradeLevel: '',
    startDate: today,
    joinedAs: 'new',
    previousSchool: '',
    lastGradePassed: '',
    stay: 'day',
    collects: [],
    duplicateReason: null,
    allergies: '',
    conditions: '',
    medicines: '',
    bloodType: '',
  }
}

// ---------------------------------------------------------------------------
// Ages
// ---------------------------------------------------------------------------

const PRE_AGES: Record<string, [number, number]> = {
  PG: [2, 3], NUR: [3, 4], ECD: [3, 4], LKG: [4, 5], PPC: [4, 5], PK: [4, 5], UKG: [5, 6], K: [5, 6], KG: [5, 6],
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

// ---------------------------------------------------------------------------
// Duplicates from the server check
// ---------------------------------------------------------------------------

export interface ServerDuplicate {
  studentId: string
  firstName: string
  lastName: string
  dateOfBirth: string
  currentGradeLevel?: string
  status?: string
}

/** Matches that still need an answer: none once a reason is given. A match who left is a re-admission. */
export function openDuplicates(matches: readonly ServerDuplicate[], draft: AdmissionDraft): { current: ServerDuplicate[]; left: ServerDuplicate[] } {
  if (draft.duplicateReason) return { current: [], left: [] }
  return {
    current: matches.filter((m) => statusGroup(m.status ?? 'active') !== 'left'),
    left: matches.filter((m) => statusGroup(m.status ?? 'active') === 'left'),
  }
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

export type CheckState = 'ok' | 'warn' | 'todo' | 'info'
export type CheckKey = 'name' | 'duplicate' | 'age' | 'guardian' | 'parents' | 'start' | 'reporting'

export interface AdmissionCheck {
  key: CheckKey
  state: CheckState
  blocking: boolean
  values?: Record<string, string | number>
  /** Text key when one state has several wordings; defaults to the state. */
  label?: string
}

export interface CheckContext {
  today: string
  /** The day ages are counted on: the first day of the term. */
  ageDay?: string
  yearStart?: string
  yearEnd?: string
  duplicates: readonly ServerDuplicate[]
  /** Finishing an admission for a student who already has a record. */
  finishing?: boolean
}

function hasGuardianWithPhone(d: AdmissionDraft): boolean {
  return d.guardians.some((g) => g.include && g.firstName.trim() && g.lastName.trim() && (g.contactRestricted || g.phone.replace(/\D/g, '').length >= 7))
}

function primaryChosen(d: AdmissionDraft): boolean {
  const named = d.guardians.filter((g) => g.include && g.firstName.trim())
  // Nobody is primary only when every guardian is marked no contact: there is no one to choose.
  if (named.length > 0 && named.every((g) => g.contactRestricted)) return !named.some((g) => g.isPrimary)
  return named.filter((g) => g.isPrimary).length === 1
}

export function admissionChecks(d: AdmissionDraft, ctx: CheckContext): AdmissionCheck[] {
  const named = d.firstName.trim().length >= 2 && d.lastName.trim().length >= 2 && !!d.dateOfBirth && !!d.gender
  const dup = openDuplicates(ctx.duplicates, d)
  const unresolved = !ctx.finishing && dup.current.length + dup.left.length > 0
  const age = ageOn(d.dateOfBirth || undefined, ctx.ageDay ?? ctx.today)
  const fits = d.gradeLevel ? ageFits(age, d.gradeLevel) : null
  const guardianOk = hasGuardianWithPhone(d) && primaryChosen(d)
  const father = !!d.fatherName.trim()
  const mother = !!d.motherName.trim()
  const inYear = !!d.startDate && (!ctx.yearStart || d.startDate >= ctx.yearStart) && (!ctx.yearEnd || d.startDate <= ctx.yearEnd)
  return [
    { key: 'name', state: named ? 'ok' : 'todo', blocking: !named },
    { key: 'duplicate', state: !named && !ctx.finishing ? 'todo' : unresolved ? 'warn' : 'ok', blocking: unresolved },
    // Age is a note, never a fault: children start late or early, and each school sets its own ages.
    { key: 'age', state: !d.gradeLevel ? 'todo' : 'ok', blocking: !d.gradeLevel, label: fits === false ? (age! > usualAges(d.gradeLevel)![1] ? 'older' : 'younger') : undefined, values: age === null ? {} : { age } },
    { key: 'guardian', state: guardianOk ? 'ok' : 'todo', blocking: !guardianOk },
    { key: 'parents', state: father && mother ? 'ok' : 'todo', blocking: false, label: father === mother ? undefined : father ? 'todoMother' : 'todoFather' },
    { key: 'start', state: inYear ? 'ok' : 'warn', blocking: !inYear },
    { key: 'reporting', state: d.reportingId.trim() ? 'ok' : 'info', blocking: false },
  ]
}

export function canAdmit(checks: readonly AdmissionCheck[]): boolean {
  return checks.every((c) => !c.blocking)
}

/** Saving as pending needs only the child and a grade. */
export function canSavePending(d: AdmissionDraft): boolean {
  return d.firstName.trim().length >= 2 && d.lastName.trim().length >= 2 && !!d.dateOfBirth && !!d.gender && !!d.gradeLevel
}

// ---------------------------------------------------------------------------
// Family search over the loaded roster
// ---------------------------------------------------------------------------

export interface FamilyHit<S extends StudentLike> {
  key: string
  name: string
  familyId: string | null
  children: S[]
  guardians: GuardianLike[]
  why: 'sibling' | 'guardian' | 'student_id' | 'family'
}

/**
 * Families matching a search by a brother or sister's name, a guardian's name,
 * a student ID or the family's name. Students in one linked family come back
 * as one result; others come back one per student. Students who left are not
 * offered.
 */
export function findFamilies<S extends StudentLike>(students: readonly S[], familyOf: ReadonlyMap<string, FamilyRef>, query: string, limit = 5): FamilyHit<S>[] {
  const q = normalizeName(query)
  if (q.length < 2) return []
  const live = students.filter((s) => statusGroup(s.status) !== 'left')
  const hits = new Map<string, FamilyHit<S>>()
  for (const s of live) {
    const fam = familyOf.get(s.studentId)
    let why: FamilyHit<S>['why'] | null = null
    if (normalizeName(`${s.firstName} ${s.lastName}`).includes(q)) why = 'sibling'
    else if ((s.studentNumber ?? '').toLowerCase().includes(q)) why = 'student_id'
    else if ((s.guardians ?? []).some((g) => normalizeName(`${g.firstName} ${g.lastName}`).includes(q))) why = 'guardian'
    else if (fam && normalizeName(fam.name).includes(q)) why = 'family'
    if (!why) continue
    const key = fam ? `f:${fam.familyId}` : `s:${s.studentId}`
    if (hits.has(key)) continue
    const children = fam ? live.filter((o) => familyOf.get(o.studentId)?.familyId === fam.familyId) : [s]
    const seen = new Set<string>()
    const guardians: GuardianLike[] = []
    for (const c of children) {
      for (const g of c.guardians ?? []) {
        const k = `${normalizeName(`${g.firstName} ${g.lastName}`)}|${g.relationship}`
        if (seen.has(k)) continue
        seen.add(k)
        guardians.push(g)
      }
    }
    hits.set(key, { key, name: fam?.name ?? `${s.lastName}`, familyId: fam?.familyId ?? null, children, guardians, why })
  }
  return [...hits.values()].slice(0, limit)
}

type SiblingGuardian = GuardianLike & {
  phone?: string | null
  isLegalGuardian?: boolean
  isLocalGuardian?: boolean
  isEmergencyContact?: boolean
  contactMasked?: boolean
}

/** The pickup, restriction and custody fields. When one can't be read, the guardian is restricted and may not pick up. */
function guardianRights(g: SiblingGuardian) {
  const restriction: unknown = g.contactRestricted
  const unread = g.contactMasked === true || typeof g.canPickup !== 'boolean' || (restriction !== undefined && typeof restriction !== 'boolean')
  return {
    canPickup: !unread && g.canPickup === true,
    ...((unread || g.contactRestricted !== undefined) && { contactRestricted: unread || g.contactRestricted }),
    ...(g.isLegalGuardian !== undefined && { isLegalGuardian: g.isLegalGuardian }),
    ...(g.isLocalGuardian !== undefined && { isLocalGuardian: g.isLocalGuardian }),
    ...(g.isEmergencyContact !== undefined && { isEmergencyContact: g.isEmergencyContact }),
  }
}

/** Who a new family is reached through: the primary contact, else the first guardian who may be contacted. */
export function familyContactGuardian(guardians: readonly GuardianDraft[]): GuardianDraft | undefined {
  const allowed = guardians.filter((g) => !g.contactRestricted)
  return allowed.find((g) => g.isPrimary) ?? allowed[0]
}

/** Guardians to carry onto the new child from a sibling's full record, primary first. */
export function guardiansFromSibling(guardians: readonly SiblingGuardian[]): GuardianDraft[] {
  // A guardian marked no contact is never the primary contact.
  const allowed = guardians.map((g) => !guardianRights(g).contactRestricted)
  const own = guardians.findIndex((g, i) => g.isPrimary && allowed[i])
  const primaryIndex = own >= 0 ? own : allowed.indexOf(true)
  return guardians.map((g, i) => ({
    firstName: g.firstName,
    lastName: g.lastName,
    relationship: g.relationship,
    phone: g.phone ?? '',
    isPrimary: i === primaryIndex,
    ...guardianRights(g),
    fromFamily: true,
    askPhone: !g.phone,
    include: true,
  }))
}

/**
 * The new child's guardian rows that are their sibling's guardians carried
 * over (same name and relationship), each pair to link as one person. Rows
 * without an id can't be linked.
 */
export function sharedGuardianPairs(sibling: { studentId: string; guardians?: readonly GuardianLike[] | null }, child: { studentId: string; guardians?: readonly GuardianLike[] | null }): SharedContactMember[][] {
  const key = (g: GuardianLike) => `${g.relationship}|${normalizeName(`${g.firstName} ${g.lastName}`)}`
  const used = new Set<string>()
  const out: SharedContactMember[][] = []
  for (const g of child.guardians ?? []) {
    if (!g.guardianId) continue
    const twin = (sibling.guardians ?? []).find((s) => s.guardianId && !used.has(s.guardianId) && key(s) === key(g))
    if (!twin?.guardianId) continue
    used.add(twin.guardianId)
    out.push([{ studentId: sibling.studentId, guardianId: twin.guardianId }, { studentId: child.studentId, guardianId: g.guardianId }])
  }
  return out
}

/** Father's and mother's names from the family's guardians, for the official-return fields. */
export function parentsFromGuardians(guardians: readonly GuardianLike[]): { fatherName: string; motherName: string } {
  const name = (rel: string) => {
    const g = guardians.find((x) => x.relationship === rel)
    return g ? `${g.firstName} ${g.lastName}`.trim() : ''
  }
  return { fatherName: name('father'), motherName: name('mother') }
}

// ---------------------------------------------------------------------------
// Payloads
// ---------------------------------------------------------------------------

const DISABILITY_NONE = 'uri://ed-fi.org/DisabilityDescriptor#NoDisability'

export interface StudentPayloadInput {
  draft: AdmissionDraft
  schoolId: string
  address?: Record<string, unknown>
}

function split(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/)
  return { firstName: parts.slice(0, -1).join(' ') || parts[0], lastName: parts.length > 1 ? parts[parts.length - 1] : parts[0] }
}

/**
 * The create-student body. Father's and mother's names become guardians when
 * no guardian with that relationship was entered, so official returns have
 * both parents; they are never the primary contact, and may pick up only when
 * the office said so.
 */
export function studentPayload({ draft: d, schoolId, address }: StudentPayloadInput): Record<string, unknown> {
  const guardians = d.guardians
    .filter((g) => g.include && g.firstName.trim() && g.lastName.trim())
    .map((g) => {
      const out: Record<string, unknown> = { firstName: g.firstName.trim(), lastName: g.lastName.trim(), relationship: g.relationship, isPrimary: g.isPrimary, canPickup: g.canPickup, hasPortalAccess: false }
      if (g.phone.trim()) out.phone = g.phone.trim()
      for (const field of ['contactRestricted', 'isLegalGuardian', 'isLocalGuardian', 'isEmergencyContact'] as const) {
        if (g[field] !== undefined) out[field] = g[field]
      }
      return out
    })
  const has = (rel: string) => guardians.some((g) => g.relationship === rel)
  // A parent left out of the rows but named here keeps their restriction.
  const restricted = (rel: string) => d.guardians.some((g) => g.relationship === rel && g.contactRestricted) && { contactRestricted: true }
  for (const [rel, name] of [['father', d.fatherName], ['mother', d.motherName]] as const) {
    if (name.trim() && !has(rel)) guardians.push({ ...split(name), relationship: rel, isPrimary: false, canPickup: d.collects.includes(rel) && !restricted(rel), hasPortalAccess: false, ...restricted(rel) })
  }

  const notes: string[] = []
  if (d.duplicateReason) notes.push(d.duplicateReason === 'twin' ? 'Duplicate check: a twin of a current student.' : 'Duplicate check: same name as another student, a different child.')
  if (d.stay === 'boarder') notes.push('Boarder.')
  const rid = d.reportingId.replace(/\D/g, '')

  const body: Record<string, unknown> = {
    firstName: d.firstName.trim(),
    lastName: d.lastName.trim(),
    dateOfBirth: d.dateOfBirth,
    gender: d.gender,
    schoolId,
    currentGradeLevel: d.gradeLevel,
  }
  if (d.otherNames.trim()) body.middleName = d.otherNames.trim()
  if (guardians.length) body.guardians = guardians
  if (rid.length === 16) body.emisStudentId = rid
  if (d.motherTongue) body.motherTongueDescriptor = d.motherTongue
  if (d.ethnicity) body.ethnicityDescriptor = d.ethnicity
  if (d.disability && d.disability !== DISABILITY_NONE) body.disabilities = [{ descriptor: d.disability }]
  if (d.copyAddress && address) body.contactInfo = { address }
  const list = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean)
  const medical: Record<string, unknown> = {}
  if (list(d.allergies).length) medical.allergies = list(d.allergies)
  if (list(d.conditions).length) medical.conditions = list(d.conditions)
  if (list(d.medicines).length) medical.medications = list(d.medicines)
  if (d.bloodType) medical.bloodType = d.bloodType
  if (Object.keys(medical).length) body.medicalInfo = medical
  if (notes.length) body.notes = notes.join(' ')
  return body
}

const ENROLLMENT_TYPE: Record<Joined, string> = { new: 'new', returning: 'returning', transfer_in: 'transfer' }

export function enrollmentPayload(d: Parameters<typeof enrollmentFields>[0], studentId: string, schoolId: string, academicYearId: string, gradeDescriptor?: string): Record<string, unknown> {
  return { studentId, schoolId, academicYearId, ...enrollmentFields(d, gradeDescriptor) }
}

/** The year's enrollment without the ids the admission path and the student supply. */
export function enrollmentFields(d: Pick<AdmissionDraft, 'gradeLevel' | 'joinedAs' | 'startDate' | 'previousSchool' | 'lastGradePassed'>, gradeDescriptor?: string): Record<string, unknown> {
  const body: Record<string, unknown> = {
    gradeLevel: d.gradeLevel,
    enrollmentType: ENROLLMENT_TYPE[d.joinedAs],
    enrollmentDate: d.startDate,
    enrollmentTypeDescriptor: 'Current',
    primarySchool: true,
    fullTimeEquivalency: 1,
    repeatGradeIndicator: false,
  }
  if (gradeDescriptor) body.entryGradeLevelDescriptor = gradeDescriptor
  if (d.joinedAs === 'transfer_in' && d.previousSchool.trim()) body.previousSchoolName = d.previousSchool.trim()
  if (d.joinedAs === 'transfer_in' && d.lastGradePassed) body.notes = `Last grade passed: ${d.lastGradePassed}`
  return body
}


export interface AdmissionInput extends StudentPayloadInput {
  gradeDescriptor?: string
  family?: AdmissionFamily
  /** The person said the child is not the record the duplicate check found. */
  confirmNewStudent?: boolean
}

/** The one-call admission body for a new student; the caller adds `requestId`. */
export function admissionBody({ gradeDescriptor, family, confirmNewStudent, ...student }: AdmissionInput): AdmissionBody {
  return {
    student: studentPayload(student) as unknown as CreateStudentDto,
    enrollment: enrollmentFields(student.draft, gradeDescriptor) as unknown as AdmissionEnrollment,
    ...(family && { family }),
    ...((confirmNewStudent || student.draft.duplicateReason) && { confirmNewStudent: true }),
  }
}
