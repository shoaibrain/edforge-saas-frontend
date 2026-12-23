/**
 * The US sample school (G-4), Alder Ridge School: the school the approved design draws, read from the
 * fixture scripts/sample-school/generate.mjs writes from the design's data file. Nobody edits that
 * fixture by hand; these builders shape its records as the API returns them, typed and checked
 * against the published @aibrains/shared-types schemas (sample-school.test.ts).
 *
 * Test only: never import this from application code.
 */

import type {
  AcademicYearResponseDto,
  CurrentUserProfileDto,
  EnrollmentResponseDto,
  FamilyListItemDto,
  SchoolResponseDto,
  SectionResponseDto,
  StaffResponseDto,
  StudentResponseDto,
  UserPermissionsResponseDto,
  WorkspaceSettingsResponseDto,
} from '@aibrains/shared-types'
import data from './sample-school.json' with { type: 'json' }

export interface SampleClass { id: string; key: string; name: string; short: string; gradeLevel: string; section: string; size: number; homeroomStaffId: string; room: string }
export interface SampleStaff {
  id: string
  key: string
  staffUniqueId: string
  firstName: string
  lastName: string
  email: string
  job: string
  role: StaffResponseDto['role']
  persona: string
  subjects?: string[]
  homeroomClassId?: string
  hireDate: string
}
export interface SampleGuardian { id: string; firstName: string; lastName: string; relation: 'mother' | 'father'; phone: string; email: string }
export interface SampleFamily { id: string; key: string; name: string; guardians: SampleGuardian[]; studentIds: string[] }
export interface SampleStudent {
  id: string
  studentNumber: string
  firstName: string
  lastName: string
  gender: StudentResponseDto['gender']
  dateOfBirth: string
  gradeLevel: string
  classId: string
  familyId: string
  enrollmentDate: string
}
export interface SamplePersona { id: string; job: string; firstName: string; lastName: string; sessionRole: string; userId: string; staffId?: string; guardianId?: string; studentId?: string }
export interface SampleSchool {
  source: { file: string; sha256: string }
  tenant: { id: string; name: string; archetype: 'GENERIC' }
  school: {
    id: string
    tenantId: string
    name: string
    shortName: string
    mark: string
    code: string
    kind: string
    schoolType: SchoolResponseDto['schoolType']
    founded: number
    address: { street: string; city: string; state: string; zipCode: string }
    phone: string
    emailDomain: string
    website: string
    principal: string
    timeZone: string
    locale: string
    currency: string
    calendarSystem: 'gregorian'
    weekStartsOn: 'monday' | 'sunday'
    schoolDays: string[]
    gradeLevels: string[]
  }
  otherSchools: Array<{ id: string; name: string; mark: string; town: string }>
  now: { date: string; time: string; iso: string; term: string }
  year: { id: string; name: string; startDate: string; endDate: string; terms: Array<{ id: string; name: string; startDate: string; endDate: string }> }
  counts: Record<'students' | 'families' | 'classes' | 'staff' | 'inToday' | 'absent' | 'notMarked' | 'staffIn' | 'boarders' | 'riders', number>
  attendanceToday: { in: number; late: number; absent: number; notMarked: number }
  personas: SamplePersona[]
  classes: SampleClass[]
  staff: SampleStaff[]
  families: SampleFamily[]
  students: SampleStudent[]
}

export const SAMPLE = data as unknown as SampleSchool

/** When the records were last written: the start of the school year, before "now". */
const STAMP = `${SAMPLE.year.startDate}T08:00:00.000Z`
const stamp = { createdAt: STAMP, updatedAt: STAMP }

const classById = new Map(SAMPLE.classes.map((c) => [c.id, c]))
const staffById = new Map(SAMPLE.staff.map((p) => [p.id, p]))
const familyById = new Map(SAMPLE.families.map((f) => [f.id, f]))
const studentById = new Map(SAMPLE.students.map((s) => [s.id, s]))

export const sampleClass = (id: string): SampleClass => classById.get(id) ?? fail('class', id)
export const sampleStaff = (id: string): SampleStaff => staffById.get(id) ?? fail('staff', id)
export const sampleFamily = (id: string): SampleFamily => familyById.get(id) ?? fail('family', id)
export const sampleStudent = (id: string): SampleStudent => studentById.get(id) ?? fail('student', id)
export const samplePersona = (id: string): SamplePersona => SAMPLE.personas.find((p) => p.id === id) ?? fail('persona', id)
export const studentsOf = (c: SampleClass): SampleStudent[] => SAMPLE.students.filter((s) => s.classId === c.id)
const name = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`

function fail(kind: string, id: string): never {
  throw new Error(`The sample school has no ${kind} ${id}`)
}

export function studentDto(s: SampleStudent): StudentResponseDto {
  const f = sampleFamily(s.familyId)
  return {
    studentId: s.id,
    schoolId: SAMPLE.school.id,
    tenantId: SAMPLE.tenant.id,
    firstName: s.firstName,
    lastName: s.lastName,
    fullName: name(s),
    dateOfBirth: s.dateOfBirth,
    gender: s.gender,
    studentNumber: s.studentNumber,
    currentGradeLevel: s.gradeLevel,
    status: 'active',
    enrollmentDate: s.enrollmentDate,
    guardians: f.guardians.map((g, i) => ({
      guardianId: g.id,
      relationship: g.relation,
      firstName: g.firstName,
      lastName: g.lastName,
      email: g.email,
      phone: g.phone,
      phoneType: 'mobile' as const,
      isPrimary: i === 0,
      hasPortalAccess: true,
      canPickup: true,
    })),
    ...stamp,
  }
}

export function staffDto(p: SampleStaff): StaffResponseDto {
  return {
    staffId: p.id,
    staffUniqueId: p.staffUniqueId,
    tenantId: SAMPLE.tenant.id,
    firstName: p.firstName,
    lastSurname: p.lastName,
    email: p.email,
    primarySchoolId: SAMPLE.school.id,
    primarySchoolName: SAMPLE.school.name,
    role: p.role,
    title: p.job,
    employmentType: 'full_time',
    employmentStatus: 'active',
    hireDate: p.hireDate,
    status: 'active',
    ...stamp,
  }
}

export function sectionDto(c: SampleClass): SectionResponseDto {
  const teacher = sampleStaff(c.homeroomStaffId)
  return {
    sectionId: c.id,
    tenantId: SAMPLE.tenant.id,
    schoolId: SAMPLE.school.id,
    academicYearId: SAMPLE.year.id,
    sectionNumber: c.section || c.gradeLevel,
    sectionName: c.name,
    gradeLevel: c.gradeLevel,
    primaryTeacherId: teacher.id,
    primaryTeacherName: name(teacher),
    roomNumber: c.room,
    meetings: [],
    staff: [{ staffId: teacher.id, classroomPosition: 'TeacherOfRecord', beginDate: SAMPLE.year.startDate }],
    keepsDailyRegister: true,
    maxEnrollment: 20,
    currentEnrollment: c.size,
    isActive: true,
    status: 'open',
    ...stamp,
  }
}

export function enrollmentDto(s: SampleStudent): EnrollmentResponseDto {
  return {
    enrollmentId: s.id.replace(/^.{8}/, 'e0000000'),
    studentId: s.id,
    studentName: name(s),
    schoolId: SAMPLE.school.id,
    schoolName: SAMPLE.school.name,
    tenantId: SAMPLE.tenant.id,
    academicYearId: SAMPLE.year.id,
    academicYearName: SAMPLE.year.name,
    gradeLevel: s.gradeLevel,
    sectionId: s.classId,
    enrollmentType: s.enrollmentDate === SAMPLE.year.startDate ? 'new' : 'returning',
    status: 'enrolled',
    enrollmentDate: s.enrollmentDate,
    ...stamp,
  }
}

export function familyListItem(f: SampleFamily): FamilyListItemDto {
  const [first] = f.guardians
  return {
    id: f.id,
    schoolId: SAMPLE.school.id,
    name: f.name,
    primaryContact: { name: name(first), phone: first.phone, email: first.email },
    createdBy: samplePersona('admin').userId,
    children: f.studentIds.map((id) => {
      const s = sampleStudent(id)
      return { studentId: s.id, firstName: s.firstName, lastName: s.lastName, studentNumber: s.studentNumber, gradeLevel: s.gradeLevel, status: 'active' }
    }),
    memberStudentIds: f.studentIds,
    ...stamp,
  }
}

export function schoolDto(): SchoolResponseDto {
  const s = SAMPLE.school
  const principal = SAMPLE.staff.find((p) => p.role === 'principal')!
  return {
    schoolId: s.id,
    schoolCode: s.code,
    name: s.name,
    shortName: s.shortName,
    schoolType: s.schoolType,
    gradeRange: { start: s.gradeLevels[0], end: s.gradeLevels[s.gradeLevels.length - 1] },
    phone: s.phone,
    email: `office@${s.emailDomain}`,
    website: `https://${s.website}`,
    address: { street1: s.address.street, city: s.address.city, state: s.address.state, zipCode: s.address.zipCode, country: 'USA' },
    principalName: s.principal,
    principalEmail: principal.email,
    status: 'active',
    timezone: s.timeZone,
    locale: s.locale,
    calendarSystem: s.calendarSystem,
    currentAcademicYearId: SAMPLE.year.id,
    studentCount: SAMPLE.students.length,
    staffCount: SAMPLE.staff.length,
    teacherCount: SAMPLE.staff.filter((p) => p.role === 'teacher').length,
    enabledGradeLevels: s.gradeLevels,
    ...stamp,
  }
}

export function academicYearDto(): AcademicYearResponseDto {
  return {
    yearId: SAMPLE.year.id,
    schoolId: SAMPLE.school.id,
    name: SAMPLE.year.name,
    startDate: SAMPLE.year.startDate,
    endDate: SAMPLE.year.endDate,
    status: 'active',
    isCurrent: true,
    calendarType: 'trimester',
    ...stamp,
  }
}

export function workspaceSettingsDto(): WorkspaceSettingsResponseDto {
  const s = SAMPLE.school
  return {
    tenantId: SAMPLE.tenant.id,
    regional: {
      defaultTimezone: s.timeZone,
      defaultLocale: s.locale,
      defaultDateFormat: 'MM/DD/YYYY',
      defaultTimeFormat: '12h',
      defaultWeekStartsOn: s.weekStartsOn,
      defaultCurrency: s.currency,
      defaultCalendarSystem: s.calendarSystem,
      enableDualDateDisplay: false,
      defaultNumberFormat: 'international',
    },
    branding: { organizationName: SAMPLE.tenant.name },
    policies: { defaultAttendancePolicy: 'daily_presence' },
    isLocked: false,
    lockHolders: [],
    onboardingCompletedAt: STAMP,
    workspaceConfirmedAt: STAMP,
    ...stamp,
  }
}

/**
 * The persona's sign-in. The organization admin is a TenantAdmin with no role at Alder Ridge (the
 * design's "Organization admin"); every other persona is a tenant user holding its one school role.
 */
export function sessionPersona(id: string) {
  const p = samplePersona(id)
  const isAdmin = p.sessionRole === 'TenantAdmin'
  return {
    persona: p,
    isAdmin,
    /** The auth store's global role, as Cognito's custom:userRole gives it (packages/types GlobalRole). */
    globalRole: (isAdmin ? 'TenantAdmin' : 'StandardUser') as 'TenantAdmin' | 'StandardUser',
    schoolRole: isAdmin ? null : p.sessionRole,
  }
}

function personaEmail(p: SamplePersona): string {
  if (p.staffId) return sampleStaff(p.staffId).email
  const guardian = p.guardianId && SAMPLE.families.flatMap((f) => f.guardians).find((g) => g.id === p.guardianId)
  if (guardian) return guardian.email
  return `${p.firstName}.${p.lastName}@example.com`.toLowerCase()
}

/** GET /users/me for the persona, in the published shape (currentUserProfileSchema). */
export function sessionProfile(id: string): CurrentUserProfileDto {
  const { persona: p, schoolRole } = sessionPersona(id)
  const school = SAMPLE.school
  return {
    userId: p.userId,
    email: personaEmail(p),
    firstName: p.firstName,
    lastName: p.lastName,
    displayName: name(p),
    globalRole: schoolRole ? 'TenantUser' : 'TenantAdmin',
    status: 'active',
    tenantId: SAMPLE.tenant.id,
    tenantName: SAMPLE.tenant.name,
    archetype: SAMPLE.tenant.archetype,
    assignments: schoolRole ? [{ schoolId: school.id, schoolName: school.name, role: schoolRole, roles: [schoolRole], schoolStatus: 'active' }] : [],
    defaultSchoolId: school.id,
    ...stamp,
  }
}

/**
 * GET /users/me/permissions for the organization admin (full access, no school role). For a
 * school role it is null: the e2e layer fails that read as the shell's own mock does
 * (e2e/fixtures/network.ts), so the app decides from ROLE_PERMISSIONS, which mirrors the
 * server's role defaults, instead of from a permission list nobody here can vouch for.
 */
export function sessionPermissions(id: string): UserPermissionsResponseDto | null {
  const { persona: p, isAdmin } = sessionPersona(id)
  return isAdmin ? { userId: p.userId, globalRole: 'TenantAdmin', isFullAccess: true, schools: [], schoolPermissions: [] } : null
}
