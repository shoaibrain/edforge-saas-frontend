/**
 * People MFE mock layer — deterministic `page.route` mocks for the endpoints the
 * people remote pages call on load (overview, staff directory) plus the staff
 * creation wizard's submit fan-out. Layer this ON TOP of the shell mocks
 * (mockShellApi) — routes registered later win, so these override the shell
 * catch-all. Reuses the E2E tenant/school constants from role-data.mjs.
 *
 * School gating: the people remote hard-gates every page on an active school —
 * PeopleLayout reads `activeSchoolId` from the `edforge-app` cookie (seeded by
 * seedRoleSession) + the shared school-context-channel. With the cookie carrying
 * schoolId 'school-e2e', the gate passes and the pages render. No
 * academic-year/current or /users/me gate on these pages (unlike academics).
 *
 * Shapes follow StaffResponseDto / StaffListResponseDto from
 * @aibrains/shared-types. The staff table + overview read `firstName` +
 * `lastSurname` (NOT lastName) and key rows on `staffId` (NOT id) — the
 * factory below carries the exact field names the components destructure.
 * Assertions in the specs stay on stable chrome (headings/column headers/
 * aria-labels) + the seeded names, so the mocks only need to be valid enough
 * for each page to render.
 */

import type { Page } from '@playwright/test'
import { E2E_TENANT } from './role-data.mjs'
import { schoolDay } from './school-day'

const { schoolId: SCHOOL_ID, tenantId: TENANT_ID, schoolName: SCHOOL_NAME } = E2E_TENANT

function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

/**
 * A StaffResponseDto-shaped record. The overview/directory read
 * firstName+lastSurname for the name, staffId for the row id, and
 * role/employmentStatus/departmentName/userId for the badges + KPI tallies.
 */
export function staff(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    staffId: 'staff-x',
    staffUniqueId: 'EMP-000',
    tenantId: TENANT_ID,
    firstName: 'Staff',
    lastSurname: 'X',
    email: 'staff.x@e2e.edforge.test',
    role: 'teacher',
    employmentType: 'full_time',
    employmentStatus: 'active',
    status: 'active',
    hireDate: '2024-04-14',
    departmentName: 'Science',
    primarySchoolId: SCHOOL_ID,
    primarySchoolName: SCHOOL_NAME,
    userId: 'user-x',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

/**
 * Deterministic staff roster shared across overview/directory mocks: a teacher,
 * a principal, and a support-staff member (with no user account) so the KPI
 * tiles + role/system-access badges all have something to render.
 */
/** A day relative to the run on the school's calendar (school-day.ts), so "today" in the mocks is the page's today. */
export const dayFrom = (offset: number) => schoolDay(offset)

/**
 * Deterministic roster for a PABSON school: working teachers, one on sick
 * leave, one on long leave, a suspended support worker, one let go who can
 * still sign in, one who resigned, people with no login or only an invite,
 * a teacher with no classroom and one with no phone.
 */
export const PEOPLE_STAFF = [
  staff({ staffId: 'staff-anita', staffUniqueId: 'AG2041', firstName: 'Anita', lastSurname: 'Gurung', email: 'anita.gurung@e2e.edforge.test', role: 'teacher', title: 'English', departmentName: 'Science', userId: 'user-anita', accessStatus: 'active', phone: '98510 33021', birthDate: '1990-02-11' }),
  staff({ staffId: 'staff-bikash', staffUniqueId: 'BR1102', firstName: 'Bikash', lastSurname: 'Rai', email: 'bikash.rai@e2e.edforge.test', role: 'principal', departmentName: 'Administration', userId: 'user-bikash', accessStatus: 'active', phone: '98510 11020', birthDate: '1978-06-01', hireDate: '2015-04-14' }),
  staff({ staffId: 'staff-chandra', staffUniqueId: 'CA3301', firstName: 'Chandra', lastSurname: 'Adhikari', email: 'chandra.adhikari@e2e.edforge.test', role: 'support_staff', title: 'Library assistant', employmentType: 'part_time', departmentName: 'Library', userId: undefined, accessStatus: 'none', phone: '98412 33010', birthDate: '1985-03-03' }),
  staff({ staffId: 'staff-sunita', staffUniqueId: 'SR2047', firstName: 'Sunita', lastSurname: 'Rai', email: 'sunita.rai@e2e.edforge.test', role: 'teacher', title: 'English', userId: 'user-sunita', accessStatus: 'invited', phone: '98510 20470', birthDate: '1992-09-09', hireDate: '2024-04-16' }),
  staff({ staffId: 'staff-prakash', staffUniqueId: 'PA2290', firstName: 'Prakash', lastSurname: 'Adhikari', email: 'prakash.adhikari@e2e.edforge.test', role: 'teacher', title: 'Science', userId: undefined, accessStatus: 'none', phone: '98412 22900', birthDate: '1994-12-01', hireDate: '2025-04-23' }),
  staff({ staffId: 'staff-rajesh', staffUniqueId: 'RY1307', firstName: 'Rajesh', lastSurname: 'Yadav', email: 'rajesh.yadav@e2e.edforge.test', role: 'teacher', title: 'Social studies', userId: 'user-rajesh', accessStatus: 'active', phone: '98420 13070', birthDate: '1996-07-07', hireDate: dayFrom(-14) }),
  staff({ staffId: 'staff-dipak', staffUniqueId: 'DB3310', firstName: 'Dipak', lastSurname: 'Basnet', email: 'dipak.basnet@e2e.edforge.test', role: 'vice_principal', title: 'Maths', userId: 'user-dipak', accessStatus: 'active', phone: '98510 33100', birthDate: '1982-05-05', hireDate: '2022-07-18' }),
  staff({ staffId: 'staff-gita', staffUniqueId: 'GD1180', firstName: 'Gita', lastSurname: 'Dahal', email: 'gita.dahal@e2e.edforge.test', role: 'teacher', title: 'English', userId: 'user-gita', accessStatus: 'active', phone: undefined, birthDate: '1988-01-20' }),
  staff({ staffId: 'staff-manisha', staffUniqueId: 'MK6012', firstName: 'Manisha', lastSurname: 'Karki', email: 'manisha.karki@e2e.edforge.test', role: 'teacher', title: 'Maths', userId: 'user-manisha', accessStatus: 'active', phone: '98510 60120', birthDate: '1991-11-11', hireDate: '2021-04-14' }),
  staff({ staffId: 'staff-kamala', staffUniqueId: 'KM3306', firstName: 'Kamala', lastSurname: 'Magar', email: 'kamala.magar@e2e.edforge.test', role: 'support_staff', title: 'Cleaning and care', userId: 'user-kamala', employmentStatus: 'suspended', accessStatus: 'disabled', phone: '98412 33061', birthDate: '1980-08-08' }),
  staff({ staffId: 'staff-bibhuti', staffUniqueId: 'BM2210', firstName: 'Bibhuti', lastSurname: 'Mukhiya', email: 'bibhuti.mukhiya@e2e.edforge.test', role: 'principal', userId: 'user-bibhuti', employmentStatus: 'terminated', terminationDate: dayFrom(-36), accessStatus: 'active', phone: '98510 22100', birthDate: '1975-04-04', hireDate: '2023-06-21' }),
  staff({ staffId: 'staff-sarita', staffUniqueId: 'SK0918', firstName: 'Sarita', lastSurname: 'Kandel', email: 'sarita.kandel@e2e.edforge.test', role: 'teacher', title: 'Maths', userId: 'user-sarita', employmentStatus: 'resigned', terminationDate: dayFrom(-58), accessStatus: 'disabled', phone: '98410 09180', birthDate: '1993-03-30', hireDate: '2024-08-03' }),
]

/** The school's leave around today: one sick (away now), one maternity (long leave), one waiting request. */
export const PEOPLE_LEAVE = [
  { leaveId: 'lv-anita', staffId: 'staff-anita', staffName: 'Anita Gurung', tenantId: TENANT_ID, schoolId: SCHOOL_ID, leaveType: 'sick', startDate: dayFrom(-1), endDate: dayFrom(0), durationType: 'full_day', totalDays: 2, reason: 'Fever, phoned in', status: 'approved', approvedByName: 'Bikash Rai', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { leaveId: 'lv-manisha', staffId: 'staff-manisha', staffName: 'Manisha Karki', tenantId: TENANT_ID, schoolId: SCHOOL_ID, leaveType: 'maternity', startDate: dayFrom(-40), endDate: dayFrom(50), durationType: 'full_day', totalDays: 91, status: 'approved', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { leaveId: 'lv-sunita', staffId: 'staff-sunita', staffName: 'Sunita Rai', tenantId: TENANT_ID, schoolId: SCHOOL_ID, leaveType: 'personal', startDate: dayFrom(-6), endDate: dayFrom(-6), durationType: 'full_day', totalDays: 1, reason: 'Tihar at home', status: 'approved', approvedByName: 'Bikash Rai', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { leaveId: 'lv-gita', staffId: 'staff-gita', staffName: 'Gita Dahal', tenantId: TENANT_ID, schoolId: SCHOOL_ID, leaveType: 'professional_development', startDate: dayFrom(0), endDate: dayFrom(1), durationType: 'full_day', totalDays: 2, reason: 'PABSON English workshop', status: 'pending', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { leaveId: 'lv-rajesh', staffId: 'staff-rajesh', staffName: 'Rajesh Yadav', tenantId: TENANT_ID, schoolId: SCHOOL_ID, leaveType: 'sick', startDate: dayFrom(3), endDate: dayFrom(3), durationType: 'half_day_pm', totalDays: 0.5, reason: "Doctor's appointment", status: 'approved', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { leaveId: 'lv-dipak', staffId: 'staff-dipak', staffName: 'Dipak Basnet', tenantId: TENANT_ID, schoolId: SCHOOL_ID, leaveType: 'personal', startDate: dayFrom(12), endDate: dayFrom(13), durationType: 'full_day', totalDays: 2, reason: "Sister's wedding", status: 'pending', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
]

/** This year's classrooms: Rajesh (new) and Gita have none, so they show "no classroom" until assigned. */
export const PEOPLE_SECTIONS = [
  { sectionId: 'sec-1', currentEnrollment: 32, maxEnrollment: 35, courseName: 'English', sectionIdentifier: '8 A', primaryTeacherId: 'staff-anita', meetings: [1, 2, 3, 4, 5].map((d) => ({ dayOfWeek: d, classPeriodId: 'p1' })) },
  { sectionId: 'sec-2', currentEnrollment: 34, maxEnrollment: 35, courseName: 'English', sectionIdentifier: '7 B', primaryTeacherId: 'staff-anita', coTeacherIds: ['staff-sunita'], meetings: [0, 2, 4].map((d) => ({ dayOfWeek: d, classPeriodId: 'p2' })) },
  { sectionId: 'sec-3', currentEnrollment: 30, maxEnrollment: 35, courseName: 'Science', sectionIdentifier: '9 A', primaryTeacherId: 'staff-prakash' },
  { sectionId: 'sec-4', currentEnrollment: 28, maxEnrollment: 35, courseName: 'Maths', sectionIdentifier: '10 A', primaryTeacherId: 'staff-manisha' },
  { sectionId: 'sec-5', currentEnrollment: 31, maxEnrollment: 40, courseName: 'Maths', sectionIdentifier: '6 A', primaryTeacherId: 'staff-dipak' },
]

export interface PeopleMockOptions {
  /** Empty roster (exercise the "No staff members found" empty state). */
  empty?: boolean
  /** Override the staff list (specs seed a specific roster). */
  staff?: Array<Record<string, unknown>>
  /** Override the school's leave. */
  leave?: Array<Record<string, unknown>>
  /** The school has staff attendance turned on. */
  staffAttendance?: boolean
  /**
   * Saved staff attendance for the range the page reads: one saved day for every school day (Saturday is
   * the weekly day off) up to today, everyone present except the marks given by staffId and day of the
   * range (1 = its first day). Without it no day is saved.
   */
  attendanceMonth?: Record<string, Record<number, 'late' | 'absent' | 'on_leave'>>
  /** Override the presence summary (GET /users/summary?view=presence). */
  presence?: Array<Record<string, unknown>>
}

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString()

/** Who opened EdForge lately: Bikash and Anita on now, Dipak a while ago, Gita only as a coarse band. */
export const PEOPLE_PRESENCE = () => [
  { userId: 'user-bikash', lastSeenAt: minutesAgo(1) },
  { userId: 'user-anita', lastSeenAt: minutesAgo(2) },
  { userId: 'user-dipak', lastSeenAt: minutesAgo(25) },
  { userId: 'user-rajesh', lastSeenAt: minutesAgo(60 * 26) },
  { userId: 'user-gita', band: 'week', coarse: true },
]

/**
 * Install people load-endpoint mocks. Call AFTER the shell fixture has run (it
 * does, via the auto `captured` fixture when specs import e2e/fixtures/test.ts),
 * so these take precedence over the shell catch-all.
 */
export async function mockPeopleApi(page: Page, opts: PeopleMockOptions = {}): Promise<void> {
  const roster = opts.staff ?? (opts.empty ? [] : PEOPLE_STAFF)

  // Staff list — the single load call for both Overview and Staff
  // (GET /api/staff?limit=20&schoolId=…[&search=…]). One page, no "load more".
  await page.route('**/api/staff?**', (r) => {
    if (r.request().method() !== 'GET') return r.fallback()
    return r.fulfill(json({ items: roster, hasMore: false, lastEvaluatedKey: undefined, total: roster.length }))
  })

  // Staff detail (drawer / detail page) — resolve any single id to the first
  // seeded record so a row click / deep link renders. GET only; POST
  // /staff/with-user + PATCH/DELETE fall through (captureStaffWrites handles them).
  await page.route('**/api/staff/*', (r) => {
    if (r.request().method() !== 'GET') return r.fallback()
    const id = new URL(r.request().url()).pathname.split('/').pop()!.split('?')[0]
    const found = roster.find((s) => s.staffId === id) ?? roster[0] ?? staff({ staffId: id })
    return r.fulfill(json(found))
  })

  // Staff sub-collections the detail page lazy-loads (assignments, credentials,
  // trainings, leave, employment-history) — empty is enough to render the tabs.
  await page.route('**/api/staff/*/assignments**', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ items: [] })) : r.fallback()))
  await page.route('**/api/staff/*/credentials**', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ items: [] })) : r.fallback()))
  await page.route('**/api/staff/*/trainings**', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ items: [] })) : r.fallback()))
  await page.route('**/api/staff/*/leave**', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ items: [] })) : r.fallback()))
  await page.route('**/api/staff/*/employment-history**', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ items: [] })) : r.fallback()))
  // The pending scheduled status change (StaffScheduledChangeResponseDto): none pending.
  await page.route('**/api/staff/*/employment-status', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ item: null })) : r.fallback()))

  // School-wide reads of the redesigned pages: leave, classrooms, configuration,
  // staff attendance and the people audit.
  const leave = opts.empty ? [] : (opts.leave ?? PEOPLE_LEAVE)
  await page.route('**/api/schools/*/leave?**', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ items: leave, truncated: false })) : r.fallback()))
  await page.route('**/api/schools/*/academic-years/current', (r) => r.fulfill(json({ yearId: 'ay-e2e', schoolId: SCHOOL_ID, name: '2083', startDate: '2026-04-14', endDate: '2027-04-13', isCurrent: true, status: 'active' })))
  await page.route('**/api/academics/sections?**', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ items: opts.empty ? [] : PEOPLE_SECTIONS, hasMore: false })) : r.fallback()))
  await page.route('**/api/schools/*/configuration', (r) =>
    r.request().method() === 'GET' ? r.fulfill(json({ schoolId: SCHOOL_ID, schoolDays: [0, 1, 2, 3, 4, 5], features: { staffAttendance: !!opts.staffAttendance } })) : r.fallback(),
  )
  await page.route('**/api/schools/*/staff-attendance?**', (r) => {
    const marks = opts.attendanceMonth
    if (!marks) return r.fulfill(json({ enabled: !!opts.staffAttendance, days: [] }))
    const params = new URL(r.request().url()).searchParams
    const from = params.get('from') ?? ''
    const to = params.get('to') ?? ''
    const last = to < dayFrom(0) ? to : dayFrom(0)
    const days: unknown[] = []
    for (let d = from, i = 1; d && d <= last; d = new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10), i += 1) {
      if (new Date(`${d}T00:00:00Z`).getUTCDay() === 6) continue
      const entries = roster.map((s) => {
        const status = marks[s.staffId as string]?.[i] ?? 'present'
        return { staffId: s.staffId, status, ...(status === 'late' && { checkIn: '09:20' }), ...(status === 'absent' && { note: 'Phoned in unwell' }) }
      })
      days.push({ schoolId: SCHOOL_ID, date: d, entries, markedBy: 'user-bikash', markedByName: 'Bikash Rai', markedAt: `${d}T03:00:00Z`, version: 1 })
    }
    return r.fulfill(json({ enabled: true, days }))
  })
  const presence = opts.presence ?? (opts.empty ? [] : PEOPLE_PRESENCE())
  await page.route('**/api/users/summary?**', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ items: presence })) : r.fallback()))
  await page.route('**/api/audit/people?**', (r) => r.fulfill(json({ items: [], hasMore: false })))

  // Users directory (people.service.ts /users) — the CreateUserModal / roles
  // surfaces read it; empty list keeps them from erroring.
  await page.route('**/api/users?**', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ items: [], hasMore: false, total: 0 })) : r.fallback()))
}

// ---------------------------------------------------------------------------
// Staff-creation wizard write capture
// ---------------------------------------------------------------------------

/** Captured wizard writes so specs can assert the exact create the UI sent. */
export interface StaffWriteCapture {
  /** POST /api/staff bodies (createUserAccount === false path). */
  staffCreates: Array<Record<string, unknown>>
  /** POST /api/staff/with-user bodies (createUserAccount === true path). */
  staffWithUserCreates: Array<Record<string, unknown>>
  /** POST /api/staff/:id/assignments bodies (additional assignments). */
  assignmentCreates: Array<{ staffId: string; body: unknown }>
}

/**
 * Capture the staff-creation fan-out. Register AFTER mockPeopleApi (later routes
 * win). The wizard fires ONE of POST /staff | POST /staff/with-user on submit,
 * then POST /staff/:id/assignments per extra assignment. Returns the created id
 * in the shape each success path reads (`.staffId` vs `.staff.staffId`).
 */
export async function captureStaffWrites(page: Page): Promise<StaffWriteCapture> {
  const captured: StaffWriteCapture = { staffCreates: [], staffWithUserCreates: [], assignmentCreates: [] }
  const newId = 'staff-created'

  // POST /staff/with-user — must be registered before the bare /staff route so
  // the more specific path wins.
  await page.route('**/api/staff/with-user', (r) => {
    if (r.request().method() !== 'POST') return r.fallback()
    captured.staffWithUserCreates.push(r.request().postDataJSON?.() as Record<string, unknown>)
    return r.fulfill(json({ staff: staff({ staffId: newId }), user: { userId: 'user-created' } }, 201))
  })

  await page.route('**/api/staff/*/assignments', (r) => {
    if (r.request().method() !== 'POST') return r.fallback()
    const staffId = new URL(r.request().url()).pathname.split('/').slice(-2)[0]
    captured.assignmentCreates.push({ staffId, body: r.request().postDataJSON?.() })
    return r.fulfill(json({ assignmentId: 'asg-created', staffId }, 201))
  })

  await page.route('**/api/staff', (r) => {
    if (r.request().method() !== 'POST') return r.fallback()
    captured.staffCreates.push(r.request().postDataJSON?.() as Record<string, unknown>)
    return r.fulfill(json(staff({ staffId: newId }), 201))
  })

  return captured
}

// ---------------------------------------------------------------------------
// Staff bulk-delete write capture (⑨ selection bar → BulkDeleteStaffModal)
// ---------------------------------------------------------------------------

export interface StaffDeleteCapture {
  /** staffIds hit by DELETE /api/staff/:id (one per selected record). */
  staffDeletes: string[]
}

/**
 * Capture the bulk-delete fan-out. Register AFTER mockPeopleApi (later routes
 * win; its /staff/:id route only handles GET and falls back otherwise).
 * `failStaffIds` return 409 instead of 204 so specs can drive the partial-
 * failure aggregate toast.
 */
export async function captureStaffDeletes(
  page: Page,
  opts: { failStaffIds?: string[] } = {},
): Promise<StaffDeleteCapture> {
  const fail = new Set(opts.failStaffIds ?? [])
  const captured: StaffDeleteCapture = { staffDeletes: [] }

  await page.route('**/api/staff/*', (r) => {
    if (r.request().method() !== 'DELETE') return r.fallback()
    const id = new URL(r.request().url()).pathname.split('/').pop()!.split('?')[0]
    captured.staffDeletes.push(id)
    if (fail.has(id)) {
      return r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'Conflict' }) })
    }
    return r.fulfill({ status: 204, body: '' })
  })

  return captured
}
