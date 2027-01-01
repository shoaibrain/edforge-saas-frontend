/**
 * Every page has a way out on a phone. The dock hides on a task (isTaskScreen), so a task page must
 * carry its own: a control you can see and press that leaves it. Opened by address, with no history
 * behind it, each page either shows the dock or a working Back, Cancel or Close.
 */
import { test, expect, type E2ERole } from '../../fixtures/test'
import { lessonId, mockSampleSchool } from '../../fixtures/sample-school'
import { settle } from '../../fixtures/core-routes'
import { SAMPLE } from '../../../test-utils/fixtures/sample-school'
import { coverPeriod } from '../../../test-utils/mocks/sample-school-cover'
import type { Page } from '@playwright/test'

const SECTION = SAMPLE.classes.find((c) => c.short === '8 B')!.id
const STUDENT = SAMPLE.students[0]!.id
const STAFF = SAMPLE.staff[0]!.id

/** A lesson with a paper in the unit test, so Enter scores and Bring scores in open on their first step. */
const LESSON = lessonId('10A', 'Science')
const COVER = coverPeriod()

const TASKS = [
  `/academics/classrooms/${SECTION}/attendance`,
  `/academics/classrooms/${SECTION}/attendance?day=2027-02-09`,
  // A Saturday: no school, nothing to take.
  `/academics/classrooms/${SECTION}/attendance?day=2027-02-06`,
  `/academics/classrooms/${SECTION}/attendance?saved=1`,
  // A class has no paper of its own, so these two open on their failed state.
  `/academics/classrooms/${SECTION}/marks`,
  `/academics/classrooms/${SECTION}/marks?view=bring`,
  `/academics/classrooms/${LESSON}/marks`,
  `/academics/classrooms/${LESSON}/marks?view=bring`,
  `/academics/classrooms/${SECTION}?mode=marks`,
  `/academics/classrooms/${SECTION}?mode=students`,
]
const ADMIN = [
  ...TASKS,
  '/academics/classrooms/create',
  `/academics/classrooms/${SECTION}/edit`,
  '/academics/curriculum/create',
  '/academics/exams/plan',
  '/academics/exams/new',
  '/academics/students/new',
  '/academics/students/import',
  `/academics/students/${STUDENT}/leave`,
  '/academics/setup/year',
  '/academics/setup/timetable',
  `/academics/timetable?view=cover&section=${COVER.sectionId}&period=${COVER.classPeriodId}`,
  '/people/transport/routes/new',
  '/people/staff/new',
  `/people/staff/${STAFF}/edit`,
  '/people/attendance?mode=mark',
  '/finance/counter',
  '/finance/payments/record',
  '/finance/invoices/generate',
  '/finance/agreements/create',
  '/finance/credit-notes/new',
  '/finance/configuration/fee-structures/new',
  '/finance/configuration/discount-rules/new',
  '/messages/send',
]

/** The dock, or what leaves the page: pressed for real, so a control behind another layer doesn't count. */
async function wayOut(page: Page): Promise<string | null> {
  const dock = page.locator('[data-dock-part]:visible')
  for (let i = 0; i < (await dock.count()); i++) {
    const bar = dock.nth(i).locator('a:visible, button:visible').first()
    if ((await bar.count()) && (await bar.click({ trial: true, timeout: 1500 }).then(() => true, () => false))) return 'dock'
  }
  const own = page.locator('a:visible, button:visible')
  for (let i = 0; i < (await own.count()); i++) {
    const el = own.nth(i)
    const name = ((await el.getAttribute('aria-label')) || (await el.innerText())).trim()
    if (!/^(Back|Cancel|Close|Done|Not now|Leave|Exit|Today|Overview)\b/i.test(name)) continue
    const before = page.url()
    if (!(await el.click({ timeout: 1500 }).then(() => true, () => false))) continue
    if (await page.waitForURL((u) => u.pathname !== new URL(before).pathname || u.search !== new URL(before).search, { timeout: 4000 }).then(() => true, () => false)) return name
  }
  return null
}

const ROLES: ReadonlyArray<{ persona: string; role: E2ERole; routes: string[] }> = [
  { persona: 'admin', role: 'TenantAdmin', routes: ADMIN },
  { persona: 'teacher', role: 'Teacher', routes: [...TASKS, '/academics/exams/new', '/people/leave'] },
]

for (const { persona, role, routes } of ROLES) {
  test.describe(`${persona}: a way out on a phone @persona-smoke`, () => {
    test.use({ role, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    for (const route of routes) {
      test(route.replaceAll(SECTION, '$section').replaceAll(LESSON, '$lesson').replaceAll(COVER.sectionId, '$cover').replaceAll(COVER.classPeriodId, '$period').replaceAll(STUDENT, '$student').replaceAll(STAFF, '$staff'), async ({ page }) => {
        await mockSampleSchool(page, { persona })
        await page.goto(route)
        await settle(page)
        expect(await wayOut(page), `no way out of ${route}`).not.toBeNull()
      })
    }
  })
}
