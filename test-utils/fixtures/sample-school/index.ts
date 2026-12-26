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
  CredentialResponseDto,
  CurrentUserProfileDto,
  DepartmentResponseDto,
  EnrollmentResponseDto,
  FamilyListItemDto,
  SchoolResponseDto,
  SectionResponseDto,
  StaffDirectoryItemDto,
  StaffResponseDto,
  StudentProfileResponseDto,
  StudentResponseDto,
  UserPermissionsResponseDto,
  WorkspaceSettingsResponseDto,
} from '@aibrains/shared-types'
import data from './sample-school.json' with { type: 'json' }
import { JOINED_ON, LEFT_ON, NOT_IN_YET, NO_HOMEROOM_TEACHER, PROFILES, STAFF_LIST, seatsIn, DRAWN_TITLE } from './drawn'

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
  bell: Array<{ id: string; name: string; startTime: string; endTime: string; kind: 'instructional' | 'lunch' }>
  closedDays: Array<{ name: string; from: string; to: string; staffWork: boolean }>
  staffAway: Array<{ staffId: string; reason: string; from: string; to: string }>
  staffNotIn: string[]
  staffLeaveWaiting: Array<{ id: string; staffId: string; type: string; from: string; to: string; schoolDays: number; askedOn: string }>
  studentLeaveWaiting: Array<{ id: string; studentId: string; type: string; from: string; to: string; schoolDays: number; askedOn: string }>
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
export const name = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`
export const classByKey = (key: string): SampleClass => SAMPLE.classes.find((c) => c.key === key) ?? fail('class', key)
/** One person by the name the design writes; a name two people share, or nobody has, stops the test. */
export function staffNamed(full: string): SampleStaff {
  const found = SAMPLE.staff.filter((p) => name(p) === full)
  return found.length === 1 ? found[0] : fail('one staff member', full)
}
export const studentNamed = (full: string): SampleStudent => SAMPLE.students.find((s) => name(s) === full) ?? fail('student', full)
/** Another record's id from this one's, so it stays the same from run to run. */
export const relatedId = (id: string, prefix: string): string => id.replace(/^.{8}/, prefix)
/** A staff member's sign-in: the persona's own, a made-up one for the rest. */
export const userIdOf = (p: SampleStaff): string => SAMPLE.personas.find((x) => x.staffId === p.id)?.userId ?? relatedId(p.id, 'a0000000')

function fail(kind: string, id: string): never {
  throw new Error(`The sample school has no ${kind} ${id}`)
}

/** The day the student joined: the Students screen's own date where it draws one. */
export const joinedOn = (s: SampleStudent): string => (s.enrollmentDate >= SAMPLE.year.startDate && JOINED_ON[name(s)]) || s.enrollmentDate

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
    status: LEFT_ON[name(s)] ? 'withdrawn' : 'active',
    enrollmentDate: joinedOn(s),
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

const drawnStaff = new Map([...STAFF_LIST, NOT_IN_YET].map((d) => [d.name, d]))
const DEPARTMENTS = [...new Set([...drawnStaff.values()].map((d) => d.department))]
const departmentId = (department: string) => relatedId(SAMPLE.school.id, `d${String(DEPARTMENTS.indexOf(department)).padStart(7, '0')}`)
export const departmentDtos = (): DepartmentResponseDto[] =>
  DEPARTMENTS.map((d) => ({ departmentId: departmentId(d), schoolId: SAMPLE.school.id, code: d.split(' ').map((w) => w.slice(0, 3)).join('-').toUpperCase(), name: d, isActive: true, ...stamp }))

// The design shows school photos; a flat tile stands in, as the captures mask every photo.
export const SAMPLE_PHOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72"><rect width="72" height="72" fill="#9a958f"/></svg>')}`
/** Alder Ridge's crest as the drawings show it, standing for the logo a school uploads. */
export const SAMPLE_CREST = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><path d="M50 4 L90 16 V48 C90 74 72 90 50 97 C28 90 10 74 10 48 V16 Z" fill="#1d3a6e"/><path d="M50 12 L83 22 V48 C83 69 68 82 50 89 C32 82 17 69 17 48 V22 Z" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/><text x="50" y="56" text-anchor="middle" font-family="Anek Latin, Inter, sans-serif" font-weight="650" font-size="36" fill="#fff">AR</text></svg>')}`

/** The design words a page by who it is about (Decide leave: "Her leave this year"). */
const DRAWN_GENDER: Record<string, StaffResponseDto['gender']> = { 'Angelina Turner': 'female', 'Paul Rivera': 'male' }

export function staffDto(p: SampleStaff): StaffResponseDto {
  const drawn = drawnStaff.get(name(p))
  const profile = PROFILES[name(p)]
  const signsIn = drawn?.seen !== 'never'
  const phone = drawn?.phone ?? (profile?.phone && `(970) 555-${profile.phone}`)
  const [street, city] = profile?.home.split(', ') ?? []
  return {
    staffId: p.id,
    staffUniqueId: p.staffUniqueId,
    tenantId: SAMPLE.tenant.id,
    firstName: p.firstName,
    lastSurname: p.lastName,
    ...(DRAWN_GENDER[name(p)] && { gender: DRAWN_GENDER[name(p)] }),
    email: p.email,
    primarySchoolId: SAMPLE.school.id,
    primarySchoolName: SAMPLE.school.name,
    role: p.role,
    title: drawn?.job ?? DRAWN_TITLE[name(p)] ?? p.job.replace(', ', ' · '),
    ...(drawn && { departmentId: departmentId(drawn.department), departmentName: drawn.department }),
    ...(phone && { phone }),
    ...(profile && {
      gender: profile.gender,
      addresses: [{ addressTypeDescriptor: 'home' as const, streetNumberName: street, city }],
      emergencyContacts: [profile.emergency],
    }),
    ...(signsIn && { userId: userIdOf(p) }),
    accessStatus: signsIn ? 'active' : 'none',
    employmentType: 'full_time',
    employmentStatus: 'active',
    hireDate: drawn ? `${drawn.since}${p.hireDate.slice(4)}` : p.hireDate,
    status: 'active',
    ...stamp,
  }
}

/** GET /staff/:id as a colleague reads it (the directory projection): no phone, address or emergency contact. */
export function staffDirectoryDto(p: SampleStaff): StaffDirectoryItemDto {
  const { staffId, userId, firstName, lastSurname, middleName, email, primarySchoolId, primarySchoolName, schoolAssignments, role, departmentId, departmentName, title, status, photoVersion, photoUrl } = staffDto(p)
  return { staffId, userId, firstName, lastSurname, middleName, email, primarySchoolId, primarySchoolName, schoolAssignments, role, departmentId, departmentName, title, status, photoVersion, photoUrl, projection: 'directory' }
}

const DAY_MS = 86_400_000

/** The papers the school keeps as credentials (GET /staff/:id/credentials), for the people the profile draws. */
export function credentialDtos(p: SampleStaff): CredentialResponseDto[] {
  return (PROFILES[name(p)]?.papers ?? []).map(([title, kind, issued, ends], i) => {
    const left = ends ? Math.round((Date.parse(`${ends}T00:00:00Z`) - Date.parse(`${SAMPLE.now.date}T00:00:00Z`)) / DAY_MS) : undefined
    return {
      credentialId: relatedId(p.id, `c${String(i + 1).padStart(7, '0')}`),
      staffId: p.id,
      tenantId: SAMPLE.tenant.id,
      credentialIdentifier: `${p.staffUniqueId}-${i + 1}`,
      credentialTypeDescriptor: kind,
      issuanceDate: issued,
      ...(ends && { expirationDate: ends }),
      issuingOrganization: kind === 'license' ? 'State of Colorado' : 'Issuing school',
      name: title,
      verificationStatus: 'verified',
      isRenewable: kind === 'license',
      renewalReminderDays: 60,
      isExpired: left !== undefined && left < 0,
      ...(left !== undefined && { daysUntilExpiration: left }),
      isExpiringSoon: left !== undefined && left >= 0 && left <= 60,
      ...stamp,
    }
  })
}

export function sectionDto(c: SampleClass): SectionResponseDto {
  const teacher = c.key === NO_HOMEROOM_TEACHER ? null : sampleStaff(c.homeroomStaffId)
  return {
    sectionId: c.id,
    tenantId: SAMPLE.tenant.id,
    schoolId: SAMPLE.school.id,
    academicYearId: SAMPLE.year.id,
    sectionNumber: c.section || 'A',
    sectionName: c.name,
    gradeLevel: c.gradeLevel,
    ...(teacher && { primaryTeacherId: teacher.id, primaryTeacherName: name(teacher) }),
    roomNumber: c.room,
    meetings: [],
    staff: teacher ? [{ staffId: teacher.id, classroomPosition: 'TeacherOfRecord', beginDate: SAMPLE.year.startDate }] : [],
    keepsDailyRegister: true,
    maxEnrollment: seatsIn(c.gradeLevel),
    currentEnrollment: c.size,
    isActive: true,
    status: 'open',
    ...stamp,
  }
}

export function enrollmentDto(s: SampleStudent): EnrollmentResponseDto {
  return {
    enrollmentId: relatedId(s.id, 'e0000000'),
    studentId: s.id,
    studentName: name(s),
    schoolId: SAMPLE.school.id,
    schoolName: SAMPLE.school.name,
    tenantId: SAMPLE.tenant.id,
    academicYearId: SAMPLE.year.id,
    academicYearName: SAMPLE.year.name,
    gradeLevel: s.gradeLevel,
    sectionId: s.classId,
    enrollmentType: s.enrollmentDate >= SAMPLE.year.startDate ? 'new' : 'returning',
    status: LEFT_ON[name(s)] ? 'withdrawn' : 'enrolled',
    enrollmentDate: joinedOn(s),
    ...stamp,
  }
}

export function studentProfileDto(s: SampleStudent): StudentProfileResponseDto {
  const { enrollmentId, academicYearId, academicYearName, gradeLevel, enrollmentDate, status } = enrollmentDto(s)
  return { ...studentDto(s), currentEnrollment: { enrollmentId, academicYearId, academicYearName, gradeLevel, enrollmentDate, status } }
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
      return { studentId: s.id, firstName: s.firstName, lastName: s.lastName, studentNumber: s.studentNumber, gradeLevel: s.gradeLevel, status: LEFT_ON[name(s)] ? 'withdrawn' : 'active' }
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
    // The school's own card and paper colour, as the design draws it (kit SCHOOLS.alder).
    branding: { colorPalette: { primary: '#1d3a6e', accent: '#1d3a6e' } },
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

/**
 * The schools the captures' organization has: the design is scored at its "few" size, three schools
 * (kit/shell.js FEW). Staff work at all three and a parent's family is at all three, so the sidebar head is
 * the switcher and a page names its school, as drawn; a student is at one.
 */
export const FEW_SCHOOLS = [SAMPLE.school, ...SAMPLE.otherSchools.slice(0, 2)]

/** GET /users/me for the persona, in the published shape (currentUserProfileSchema). */
export function sessionProfile(id: string): CurrentUserProfileDto {
  const { persona: p, schoolRole } = sessionPersona(id)
  const school = SAMPLE.school
  const worksAt = schoolRole === 'Student' ? [school] : FEW_SCHOOLS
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
    assignments: schoolRole ? worksAt.map((at) => ({ schoolId: at.id, schoolName: at.name, role: schoolRole, roles: [schoolRole], schoolStatus: 'active' })) : [],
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
