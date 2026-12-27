/**
 * The two-school persona (#522, S12-06): one organization admin running two
 * schools in two districts of one province, for the Schools hub (P-6).
 *
 * Layer it on top of the shell mocks (routes registered later win):
 *
 *   test.beforeEach(async ({ page }) => { await mockTwoSchools(page) })
 *
 * Each school answers its own Today reads (current year, attendance overview,
 * classrooms, trend) and its year's finance summary, keyed by the school id in
 * the request, so a hub row can be checked against the figures served for it:
 *
 *   - Secondary (the active school): 2 of 4 classrooms taken, 60 of 120
 *     students marked; NPR 5,00,000 billed, 3,20,000 collected (64%).
 *   - Basic: every classroom taken (3 of 3), 81 of 90 present (90%);
 *     NPR 2,00,000 billed, 1,50,000 collected (75%).
 *
 * The Secondary is the admin's last-used school, so it opens active and its
 * open classrooms give the module badges something to count off the hub.
 * A request for any other school falls through to the shell mocks.
 */

import type { Page, Route } from '@playwright/test'
import { activeSchoolKey } from '@edforge/config/user-storage'
import { E2E_SCHOOL_ADDRESSES, E2E_SECOND_SCHOOL, E2E_TENANT, TWO_SCHOOL_ADMIN } from './role-data.mjs'
import { dashboardSummary } from './finance'
import { schoolDay } from './school-day'

interface SchoolDayFigures {
  classrooms: number
  taken: number
  students: number
  marked: number
  present: number
}

export interface TwoSchoolEntry {
  schoolId: string
  name: string
  code: string
  type: string
  yearId: string
  today: SchoolDayFigures
  /** The year's finance summary figures (owedSummary's paid so far is collected ÷ billed). */
  billed: number
  collected: number
  /** Not due + late = outstanding, as owedSummary checks. */
  notDue: number
  late: number
}

export const TWO_SCHOOLS: readonly TwoSchoolEntry[] = [
  {
    schoolId: E2E_TENANT.schoolId,
    name: E2E_TENANT.schoolName,
    code: 'E2E-01',
    type: 'secondary',
    yearId: E2E_TENANT.academicYearId,
    today: { classrooms: 4, taken: 2, students: 120, marked: 60, present: 54 },
    billed: 500000,
    collected: 320000,
    notDue: 90000,
    late: 90000,
  },
  {
    schoolId: E2E_SECOND_SCHOOL.schoolId,
    name: E2E_SECOND_SCHOOL.schoolName,
    code: E2E_SECOND_SCHOOL.schoolCode,
    type: E2E_SECOND_SCHOOL.schoolType,
    yearId: E2E_SECOND_SCHOOL.academicYearId,
    today: { classrooms: 3, taken: 3, students: 90, marked: 90, present: 81 },
    billed: 200000,
    collected: 150000,
    notDue: 30000,
    late: 20000,
  },
]

/** Paid so far by value, whole percent, as the hub shows it. */
export const paidPct = (s: TwoSchoolEntry): number => Math.round((s.collected / s.billed) * 100)

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

const bySchool = new Map(TWO_SCHOOLS.map((s) => [s.schoolId, s]))
const fromQuery = (route: Route) => bySchool.get(new URL(route.request().url()).searchParams.get('schoolId') ?? '')
const fromPath = (route: Route) => {
  const id = /\/schools\/([^/]+)\//.exec(new URL(route.request().url()).pathname)?.[1]
  return id ? bySchool.get(id) : undefined
}

const sectionId = (s: TwoSchoolEntry, i: number) => `${s.schoolId}-sec-${i + 1}`

/** Spreads n students over k classrooms, the first ones taking the remainder. */
const share = (n: number, k: number, i: number) => Math.floor(n / k) + (i < n % k ? 1 : 0)

function overview(s: TwoSchoolEntry, date: string) {
  const { classrooms, taken, students, marked, present } = s.today
  const sections = Array.from({ length: classrooms }, (_, i) => {
    const studentCount = share(students, classrooms, i)
    return {
      sectionId: sectionId(s, i),
      sectionNumber: String(i + 1),
      courseName: `Grade ${i + 1}`,
      studentCount,
      recordedCount: i < taken ? studentCount : 0,
      isComplete: i < taken,
      expected: true,
      keepsDailyRegister: true,
    }
  })
  return {
    schoolId: s.schoolId,
    date,
    isInstructionalDay: true,
    todaySummary: {
      date,
      totalStudents: students,
      totalRecorded: marked,
      present,
      absent: marked - present,
      late: 0,
      excused: 0,
      // The server's rate is over every enrolled student.
      attendanceRate: Math.round((present / students) * 10000) / 100,
    },
    sectionCompletion: { totalSections: classrooms, sectionsWithAttendance: taken, sections },
  }
}

function classrooms(s: TwoSchoolEntry) {
  const { classrooms: k, students } = s.today
  return Array.from({ length: k }, (_, i) => ({
    sectionId: sectionId(s, i),
    sectionNumber: String(i + 1),
    sectionName: null,
    courseName: `Grade ${i + 1}`,
    courseCode: null,
    currentEnrollment: share(students, k, i),
    maxEnrollment: 40,
    locationRoomNumber: null,
    isActive: true,
    keepsDailyRegister: true,
  }))
}

/** The last five school days before today, steady around the school's rate. */
function trend(s: TwoSchoolEntry, today: string) {
  const base = Math.round((s.today.present / Math.max(1, s.today.marked)) * 100)
  const day = new Date(`${today}T00:00:00Z`)
  return [5, 4, 3, 2, 1].map((back, i) => {
    const d = new Date(day)
    d.setUTCDate(d.getUTCDate() - back)
    const rate = Math.min(100, base - 2 + (i % 3))
    return {
      date: d.toISOString().slice(0, 10),
      totalStudents: s.today.students,
      totalRecorded: s.today.students,
      present: Math.round((rate / 100) * s.today.students),
      absent: s.today.students - Math.round((rate / 100) * s.today.students),
      late: 0,
      excused: 0,
      attendanceRate: rate,
    }
  })
}

function summary(s: TwoSchoolEntry) {
  return dashboardSummary({
    schoolId: s.schoolId,
    totalInvoiced: s.billed,
    totalCollected: s.collected,
    outstanding: s.notDue + s.late,
    overdue: s.late,
    collectionRate: paidPct(s),
    agingReport: [
      { label: 'Current', minDays: 0, maxDays: 0, count: 2, amount: s.notDue },
      { label: '1-30', minDays: 1, maxDays: 30, count: 1, amount: s.late },
    ],
    truncated: false,
  })
}

export async function mockTwoSchools(page: Page): Promise<void> {
  const user = TWO_SCHOOL_ADMIN
  const today = schoolDay()

  // The last-used school, as the shell keeps it; once only, so a school picked in the test stays picked.
  await page.addInitScript(
    ([key, id]) => {
      if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, id)
    },
    [activeSchoolKey(user.id), E2E_TENANT.schoolId] as const,
  )

  await page.route('**/api/schools?**', (route) =>
    route.fulfill(
      json({
        items: TWO_SCHOOLS.map((s) => ({
          schoolId: s.schoolId,
          tenantId: E2E_TENANT.tenantId,
          name: s.name,
          schoolCode: s.code,
          schoolType: s.type,
          status: 'active',
          calendarSystem: 'bikram_sambat',
          currentAcademicYearId: s.yearId,
          address: E2E_SCHOOL_ADDRESSES[s.schoolId],
          enabledGradeLevels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
        })),
        hasMore: false,
      }),
    ),
  )

  await page.route('**/api/users/me', (route) =>
    route.fulfill(
      json({
        id: user.id,
        email: user.email,
        name: user.name,
        firstName: user.firstName,
        lastName: user.lastName,
        displayName: user.displayName,
        tenantId: E2E_TENANT.tenantId,
        tenantName: E2E_TENANT.tenantName,
        globalRole: user.globalRole,
        assignments: TWO_SCHOOLS.map((s) => ({ schoolId: s.schoolId, schoolName: s.name, role: user.assignments[s.schoolId] })),
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
    ),
  )

  await page.route(`**/api/tenants/${E2E_TENANT.tenantId}`, (route) =>
    route.fulfill(
      json({
        id: E2E_TENANT.tenantId,
        name: E2E_TENANT.tenantName,
        subdomain: E2E_TENANT.subdomain,
        archetype: E2E_TENANT.archetype,
        country: E2E_TENANT.country,
        tier: 'BASIC',
        createdAt: '2026-01-01T00:00:00.000Z',
        schools: TWO_SCHOOLS.map((s) => s.schoolId),
        activeSchoolYear: E2E_TENANT.academicYearId,
      }),
    ),
  )

  await page.route('**/api/schools/*/academic-years/current**', (route) => {
    const s = fromPath(route)
    if (!s) return route.fallback()
    return route.fulfill(
      json({ yearId: s.yearId, name: E2E_TENANT.academicYearName, isCurrent: true, status: 'active', startDate: '2025-04-14', endDate: '2026-04-13', terms: [] }),
    )
  })

  await page.route('**/api/academics/attendance/overview**', (route) => {
    const s = fromQuery(route)
    return s ? route.fulfill(json(overview(s, today))) : route.fallback()
  })

  await page.route('**/api/academics/sections**', (route) => {
    const s = fromQuery(route)
    return s && route.request().method() === 'GET' ? route.fulfill(json({ items: classrooms(s), hasMore: false })) : route.fallback()
  })

  // Home's year classrooms: the one-read summary (SectionsSummaryResponseDto), registered after the list so it wins.
  await page.route('**/api/academics/sections/summary**', (route) => {
    const s = fromQuery(route)
    if (!s || route.request().method() !== 'GET') return route.fallback()
    const items = classrooms(s).map((c) => ({
      sectionId: c.sectionId,
      sectionNumber: c.sectionNumber,
      courseName: c.courseName,
      studentCount: c.currentEnrollment,
      attendance: { recordedCount: 0, byStatus: {}, state: c.currentEnrollment ? 'not_started' : 'empty' },
      gradebook: null,
    }))
    return route.fulfill(json({ schoolId: s.schoolId, date: today, termId: null, items }))
  })

  await page.route('**/api/academics/attendance/trend**', (route) => {
    const s = fromQuery(route)
    return s ? route.fulfill(json(trend(s, today))) : route.fallback()
  })

  await page.route('**/api/finance/schools/*/dashboard/summary**', (route) => {
    const s = fromPath(route)
    return s ? route.fulfill(json(summary(s))) : route.fallback()
  })
}
