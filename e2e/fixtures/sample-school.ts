/**
 * The US sample school as an e2e mock layer (G-4): Alder Ridge School, the school the approved
 * design draws, from the fixture generated from the design's data file.
 *
 *   await mockSampleSchool(page, { persona: 'admin' })
 *
 * The signed-in person is the persona's record (Rachel Bennett, Claire Greene, Sarah Carter, ...)
 * in its own role: the organization admin is a TenantAdmin with no role at the school, the others
 * hold their one school role; 'visitor' is signed out. Pair it with test.use({ role }) of the
 * persona's sessionRole so the shell's own mock layer answers as the same role. The tenant is GENERIC with US regional settings, the school list is Alder Ridge and the
 * organization's other schools, and the page's clock is frozen at 10:48 AM Mountain time on
 * Wednesday, February 10, 2027. Each persona reads the school as the approved screens draw it for
 * that role, lists in the drawn order. The sample school's handlers answer first; a request they don't
 * answer falls through to mockShellApi.
 */

import type { Page } from '@playwright/test'
import { FEW_SCHOOLS, SAMPLE, classByKey, schoolDto, sessionPermissions, sessionPersona, sessionProfile, staffNamed, studentNamed } from '../../test-utils/fixtures/sample-school'
import { lessonSectionDto, lessonsOf } from '../../test-utils/fixtures/sample-school/day'
import { PAID_RECEIPT, WAITING_RECEIPT } from '../../test-utils/fixtures/sample-school/receipts'
import { UNIT_TEST, WINTER_EXAM } from '../../test-utils/fixtures/sample-school/exam-sheets'
import { SAMPLE_EXAMS } from '../../test-utils/fixtures/sample-school/exams'
import { PERIOD_ROLL } from '../../test-utils/fixtures/sample-school/drawn'
import { LATE_INVOICES } from '../../test-utils/fixtures/sample-school/money'
import { sampleSchoolHandlers } from '../../test-utils/mocks/sample-school'
import { coverPeriod } from '../../test-utils/mocks/sample-school-cover'
import { LEAVING_PUPIL } from '../../test-utils/fixtures/sample-school/leaving'
import { serveHandlers } from './msw-route'
import { AUTH_STORAGE_KEY } from './role-data.mjs'
import { fixDate } from './fix-date'

const json = (body: unknown) => ({ contentType: 'application/json', body: JSON.stringify(body) })
const gets = (page: Page, glob: string, body: () => unknown) => page.route(glob, (route) => (route.request().method() === 'GET' ? route.fulfill(json(body())) : route.fallback()))

import { PHOTO_FORM, TRIP_FORM } from '../../test-utils/fixtures/sample-school/forms'

/** The persona ids mockSampleSchool takes: every persona of the fixture, and the signed-out visitor. */
export const SAMPLE_PERSONA_IDS = [...SAMPLE.personas.map((p) => p.id), 'visitor'] as const

export const lessonId = (classKey: string, subject: string) => lessonSectionDto(lessonsOf(classKey).find((l) => l.subject === subject)!).sectionId

/** The record each approved screen is drawn on, by screen id or its start; the rest open on the first of each kind below. */
import { BUS_2_ROUTE } from '../../test-utils/fixtures/sample-school/transport'
const DRAWN_ON: ReadonlyArray<readonly [screen: string, record: () => Record<string, string>]> = [
  ['pending-forms-answer--two-children', () => ({ formId: PHOTO_FORM.formId, studentId: studentNamed('Anna Carter').id })],
  ['pending-forms-answer', () => ({ formId: TRIP_FORM.formId })],
  // The drawn route and bus are Mill Creek's, Bus 2.
  ['people-transport-route-detail', () => ({ routeId: BUS_2_ROUTE.routeId })],
  ['people-transport-bus', () => ({ vehicleId: BUS_2_ROUTE.vehicleId! })],
  ['final-transport-route-fee', () => ({ routeId: BUS_2_ROUTE.routeId })],
  ['finance-payments-refund', () => ({ paymentId: PAID_RECEIPT.payment.id })],
  // The public inquiry link: any token opens the sample school's form.
  ['final-inquiries-public-form', () => ({ schoolSlug: 'sample' })],
  // A printed paper's check: any token opens the sample school's paper.
  ['final-verify-paper', () => ({ paperId: 'sample' })],
  ['finance-payments-receipt--waiting', () => ({ paymentId: WAITING_RECEIPT.payment.id })],
  ['finance-payments-receipt', () => ({ paymentId: PAID_RECEIPT.payment.id })],
  ['finance-billing-invoice', () => ({ invoiceId: LATE_INVOICES.find((i) => i.invoiceNumber === 'INV-2026-0412')!.id })],
  ['academics-classes-rollcall--period', () => ({ sectionId: lessonId(PERIOD_ROLL.classKey, PERIOD_ROLL.subject) })],
  ['academics-classes-marks', () => ({ sectionId: lessonId('10A', 'Science') })],
  ['academics-exams-exam', () => ({ examId: WINTER_EXAM.examId })],
  ['academics-exams-results', () => ({ examId: SAMPLE_EXAMS.find((e) => e.examName === 'Fall term exams')!.examId })],
  ['academics-exams-', () => ({ examId: UNIT_TEST.examId })],
  // Drawn on Preston Sullivan, whom the design's data file does not have: a made-up record, on no roll.
  ['pending-leaving-leave-school', () => ({ studentId: LEAVING_PUPIL.studentId })],
  ['people-staff-give-login', () => ({ staffId: staffNamed('Rebecca Sanders').id })],
  // The profile's other three people, and their own pages (design 2.0.2).
  ['people-staff-staff-profile--office', () => ({ staffId: staffNamed('Nathan Lawson').id })],
  ['people-staff-staff-profile--as-staff', () => ({ staffId: staffNamed('Nathan Lawson').id })],
  ['people-staff-staff-profile--nurse', () => ({ staffId: staffNamed('Grace Holloway').id })],
  ['people-staff-staff-profile--as-nurse', () => ({ staffId: staffNamed('Grace Holloway').id })],
  ['people-staff-staff-profile--driver', () => ({ staffId: staffNamed('Robert Turner').id })],
  ['people-staff-staff-profile--as-driver', () => ({ staffId: staffNamed('Robert Turner').id })],
  ['final-documents-staff-papers--claire', () => ({})],
  ['final-documents-staff-papers', () => ({ staffId: staffNamed('Robert Turner').id })],
  ['final-hostel-part-month', () => ({ familyId: studentNamed('Ava Hernandez').familyId })],
  // Grade 6 A Art in Period 2, waiting for Paige Lawson.
  ['academics-timetable-cover', () => ({ coverSectionId: coverPeriod().sectionId, coverPeriodId: coverPeriod().classPeriodId })],
  ['finance-accounts-payment-plan', () => ({ familyId: studentNamed('Alexandra Kowalski-Brennan').familyId })],
]

/** Screens whose page sits at another address than the locked one; `$params` are filled like the route's. */
const BUILT_AT: Readonly<Record<string, string>> = {
  'academics-classes-grading-policies': '/academics/classrooms?tab=policies',
  'finance-billing-bill-students': '/finance/invoices/generate',
  'finance-billing-invoices': '/finance/accounts?view=bills',
  'people-residence-allocate-bed': '/people/residence/rooms?give=1',
  'people-residence-out-passes': '/people/residence?view=passes',
  'shell-today-approvals': '/home#decisions',
  // The organization admin's Today across schools has its own address; the locked map names Today's.
  ...Object.fromEntries(['', '--empty', '--error', '--loading', '--offline', '--quicklook'].map((state) => [`shell-schools-all-schools${state}`, '/schools'])),
  'shell-settings-rooms': '/academics/setup/rooms',
}

/**
 * A capture's route with its record filled in: Grade 8 B, Ethan Carter and his family, Claire Greene,
 * unless the screen draws another. A record the sample school doesn't hold yet (an invoice, a
 * bus route) stays as written, so its page says the record is missing.
 */
export function sampleRoute(screen: string, route: string, search?: string): string {
  // Search has no page of its own: the locked map gives its captures "/search", and each opens it over a page.
  if (route === '/search') return screen.startsWith('shell-search-search--in-a-list') ? '/finance/invoices' : '/home'
  // Settings places drawn as sections of /settings are views of it; the locked map names only the address.
  const view = route === '/settings' && /^(?:pending-settings|people-transport)-(student-photos|transport-rules)/.exec(screen)?.[1]
  if (view) return `/settings?view=${view}`
  const ethan = studentNamed('Ethan Carter')
  const record: Record<string, string> = { sectionId: classByKey('8B').id, studentId: ethan.id, familyId: ethan.familyId, staffId: staffNamed('Claire Greene').id, ...DRAWN_ON.find(([start]) => screen.startsWith(start))?.[1]() }
  const path = (BUILT_AT[screen] ?? route).replace(/\$(\w+)/g, (written, key: string) => record[key] ?? written)
  if (!search) return path
  // A sheet opened on another view's route (map.json `search`): every key must be filled, or the capture would open nothing.
  const query = search.replace(/\$(\w+)/g, (written, key: string) => {
    if (record[key] === undefined) throw new Error(`${screen}: search names $${key}, which the sample school's record for it doesn't give (DRAWN_ON)`)
    return encodeURIComponent(record[key])
  })
  return `${path}?${query}`
}

/**
 * The server's dry run over the sample school: a row lacking a name or a birthday waits for a fix,
 * a student already on the roll is skipped, a class the year doesn't have is held, and the duplicate
 * check is on, so the same child twice in one file holds the second row.
 */
function importDryRun(students: Record<string, string>[], classes: ReadonlySet<string>) {
  const needed = [['firstName', 'first_name_required'], ['lastName', 'last_name_required'], ['birthDate', 'birth_date_invalid']] as const
  const onRoll = new Set(SAMPLE.students.map((s) => `${s.firstName} ${s.lastName}|${s.dateOfBirth}`))
  const seen = new Map<string, number>()
  const rows = students.map((student, i) => {
    const row = i + 1
    const missing = needed.find(([field]) => !student[field])
    if (missing) return { row, outcome: 'fix', reasons: [{ code: missing[1], field: missing[0], message: missing[1] }] }
    const key = `${student.firstName} ${student.lastName}|${student.birthDate}`
    const earlier = seen.get(key)
    if (earlier) return { row, outcome: 'fix', reasons: [{ code: 'repeated_in_file', message: `The same child as row ${earlier}`, otherRow: earlier }] }
    seen.set(key, row)
    if (onRoll.has(key)) return { row, outcome: 'skip', reasons: [{ code: 'already_here', message: 'Same name and birthday' }] }
    if (student.section && !classes.has(`${student.gradeLevel}|${student.section}`)) return { row, outcome: 'fix', reasons: [{ code: 'section_not_found', field: 'section', message: 'No open classroom has that name' }] }
    return { row, outcome: 'new', reasons: [] }
  })
  const count = (outcome: string) => rows.filter((r) => r.outcome === outcome).length
  return { dryRun: true, imported: 0, enrolled: 0, skipped: count('skip'), errors: [], rows, counts: { new: count('new'), update: 0, fix: count('fix'), skip: count('skip') } }
}

export async function mockSampleSchool(page: Page, opts: { persona: string; /** Another moment than the school's `now` (ISO): a state the design draws on another day. */ now?: string }): Promise<void> {
  const school = SAMPLE.school

  await fixDate(page, opts.now ?? SAMPLE.now.iso)
  await serveHandlers(page, sampleSchoolHandlers({ persona: opts.persona, drawn: true, now: opts.now }), { skip: (url) => /^\/api\/(users\/me(\/|$)|tenants\/[^/]+$|schools$)/.test(url.pathname) })

  if (opts.persona === 'visitor') {
    // Signed out: the seeded session is taken away before the app reads it.
    await page.addInitScript((key) => window.localStorage.removeItem(key), AUTH_STORAGE_KEY)
  } else {
    const { persona: p, globalRole } = sessionPersona(opts.persona)
    // The persona's own sign-in in place of the role fixture's E2E user, and Alder Ridge as the open school.
    await page.addInitScript(
      ([key, value]) => window.localStorage.setItem(key, value),
      [AUTH_STORAGE_KEY, JSON.stringify({ state: { user: { id: p.userId, tenantId: SAMPLE.tenant.id, globalRole }, isAuthenticated: true }, version: 0 })],
    )
    const app = (await page.context().cookies()).find((c) => c.name === 'edforge-app')
    if (app) {
      const value = JSON.parse(decodeURIComponent(app.value)) as { state: Record<string, unknown> }
      value.state = { ...value.state, activeSchoolId: school.id, activeSchoolStatus: 'active' }
      await page.context().addCookies([{ ...app, value: encodeURIComponent(JSON.stringify(value)) }])
    }
    const permissions = sessionPermissions(opts.persona)
    await gets(page, '**/api/users/me', () => sessionProfile(opts.persona))
    await page.route('**/api/users/me/permissions**', (route) =>
      route.request().method() !== 'GET'
        ? route.fallback()
        : permissions
          ? route.fulfill(json(permissions))
          : route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Not mocked' }) }),
    )
  }
  // The Import page's check of a chosen file (a dry run): a row lacking a name or a birthday waits for a fix.
  await page.route('**/api/academics/students/import', (route) => {
    const body = route.request().method() === 'POST' ? (route.request().postDataJSON() as { dryRun?: boolean; students: Record<string, string>[] }) : null
    return body?.dryRun ? route.fulfill(json(importDryRun(body.students, new Set(SAMPLE.classes.map((c) => `${c.gradeLevel}|${c.section}`))))) : route.fallback()
  })
  await gets(page, '**/api/tenants/*', () => ({
    id: SAMPLE.tenant.id,
    name: SAMPLE.tenant.name,
    subdomain: 'alderridge',
    archetype: SAMPLE.tenant.archetype,
    country: 'USA',
    tier: 'BASIC',
    createdAt: `${SAMPLE.year.startDate}T08:00:00.000Z`,
    schools: FEW_SCHOOLS.map((o) => o.id),
    activeSchoolYear: SAMPLE.year.id,
  }))
  // The workspace's schools, asked for with a query (the Schools page) or without one (Add staff).
  const schools = () => ({
    items: [
      schoolDto(),
      ...SAMPLE.otherSchools.slice(0, FEW_SCHOOLS.length - 1).map((o) => ({ ...schoolDto(), schoolId: o.id, schoolCode: o.mark, name: o.name, shortName: o.name, address: { street1: o.town, city: o.town, state: school.address.state, zipCode: school.address.zipCode, country: 'USA' }, studentCount: undefined, staffCount: undefined, teacherCount: undefined })),
    ],
    hasMore: false,
  })
  await gets(page, '**/api/schools', schools)
  await gets(page, '**/api/schools?**', schools)
}
