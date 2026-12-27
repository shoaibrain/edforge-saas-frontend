// Every Back must open a real page. Each page with one is opened by its address and
// from its list, on a phone (@phone) and on a computer, and every Back it draws is pressed.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { mockExamsApi } from '../../fixtures/exams'
import { mockFinanceApi } from '../../fixtures/finance'
import { mockSampleSchool, sampleRoute } from '../../fixtures/sample-school'
import { classByKey, staffNamed, studentNamed } from '../../../test-utils/fixtures/sample-school'
import { SAMPLE_EXAMS } from '../../../test-utils/fixtures/sample-school/exams'
import type { E2ERole } from '../../fixtures/role-data.mjs'

interface Screen {
  name: string
  mock: (page: Page) => Promise<unknown>
  role?: E2ERole
  address: string
  /** The list the page is opened from. */
  list?: string
  /** A computer draws a Back here too; a phone always does. */
  computer?: boolean
}

const admin = (page: Page) => mockSampleSchool(page, { persona: 'admin' })
const teacher = (page: Page) => mockSampleSchool(page, { persona: 'teacher' })
const courses = async (page: Page) => {
  await mockAcademicsApi(page)
  await mockExamsApi(page)
}
// School setup counts the school's rooms and school day, which the sample school leaves unanswered.
const setup = async (page: Page) => {
  await admin(page)
  await page.route(/\/api\/schools\/[^/]+\/(bell-schedules|locations)(\?|$)/, (r) => r.fulfill({ json: { items: [], hasMore: false } }))
}
const finance = (page: Page) => mockFinanceApi(page)

const student = sampleRoute('academics-students-record', '/academics/students/$studentId')

const SCREENS: Screen[] = [
  { name: 'a student record', mock: admin, address: student, list: '/academics/students' },
  { name: "a student record's attendance", mock: admin, address: `${student}?tab=attendance`, list: student },
  { name: 'a classroom', mock: admin, address: `/academics/classrooms/${classByKey('8B').id}`, list: '/academics/classrooms' },
  { name: 'a course', mock: courses, address: '/academics/curriculum/33333333-3333-4333-8333-000000000001', list: '/academics/curriculum' },
  { name: 'the curriculum', mock: courses, address: '/academics/curriculum', list: '/academics' },
  { name: 'an exam', mock: admin, address: `/academics/exams/${SAMPLE_EXAMS[0]!.examId}`, list: '/academics/exams' },
  { name: 'the classroom form, read only', mock: teacher, role: 'Teacher', address: '/academics/classrooms/create', computer: true },
  { name: 'adding a course without the right', mock: teacher, role: 'Teacher', address: '/academics/curriculum/create', computer: true },
  { name: 'editing a course without the right', mock: courses, role: 'Teacher', address: '/academics/curriculum/33333333-3333-4333-8333-000000000001/edit', computer: true },
  { name: 'a staff record', mock: admin, address: `/people/staff/${staffNamed('Claire Greene').id}`, list: '/people/staff' },
  { name: 'staff attendance', mock: admin, address: '/people/attendance', list: '/people/staff' },
  { name: 'an invoice', mock: finance, address: '/finance/invoices/inv-1', list: '/finance/invoices' },
  { name: 'a student account', mock: finance, address: `/finance/accounts/stu-aarav`, list: '/finance/accounts' },
  { name: 'a receipt', mock: finance, address: '/finance/payments/pay-prev/receipt', list: '/finance/payments' },
  { name: 'school setup, rooms', mock: setup, address: '/academics/setup/rooms', list: '/academics/setup' },
  { name: 'school setup, the school day', mock: setup, address: '/academics/setup/day', list: '/academics/setup' },
  { name: 'preferences', mock: admin, address: '/settings/preferences', list: '/settings' },
  { name: 'admit a student', mock: admin, address: '/academics/students/new', list: '/academics/students' },
  { name: 'import students', mock: admin, address: '/academics/students/import', list: '/academics/students' },
  { name: 'leaving school', mock: admin, address: `${student}/leave`, list: student },
  { name: 'add a classroom', mock: admin, address: '/academics/classrooms/create', list: '/academics/classrooms' },
  { name: 'edit a classroom', mock: admin, address: `/academics/classrooms/${classByKey('8B').id}/edit`, list: '/academics/classrooms' },
  { name: 'add a course', mock: courses, address: '/academics/curriculum/create', list: '/academics/curriculum' },
  { name: 'a new exam', mock: admin, address: '/academics/exams/new', list: '/academics/exams' },
  { name: 'edit an exam', mock: admin, address: `/academics/exams/${SAMPLE_EXAMS[0]!.examId}/edit`, list: '/academics/exams' },
  { name: 'add staff', mock: admin, address: '/people/staff/new', list: '/people/staff' },
  { name: 'edit staff', mock: admin, address: `/people/staff/${staffNamed('Claire Greene').id}/edit`, list: '/people/staff' },
  { name: 'the payment counter', mock: finance, address: '/finance/counter', list: '/finance/payments' },
  { name: 'billing students', mock: finance, address: '/finance/invoices/generate', list: '/finance/invoices' },
]

// The phone dock's Back or close, a form's Cancel, or a link or button with a left arrow
// (a pager's arrow says "Previous").
const BACKS = [
  '[data-dock-back]:visible',
  '[data-dock-instead]:visible',
  ':is(a, button):has-text("Cancel"):visible',
  ':is(a, button)[aria-label="Cancel"]:visible',
  ':is(a, button):text-matches("^\\s*←"):visible',
  ...['chevron-left', 'arrow-left'].flatMap((arrow) =>
    ['a', 'button'].map((tag) => `${tag}:has(svg.lucide-${arrow}):not([aria-label*="revious" i]):not([data-dock-back]):visible`),
  ),
].join(', ')

async function open(page: Page, screen: Screen, way: 'address' | 'list') {
  if (way === 'address') {
    await page.goto(screen.address)
  } else {
    await page.goto(screen.list!)
    await settled(page)
    // What a press on the list's row does (navigateApp), which every list draws differently.
    await page.evaluate((to) => window.dispatchEvent(new CustomEvent('edforge:navigate', { detail: { to }, cancelable: true })), screen.address)
    await page.waitForURL((url) => `${url.pathname}${url.search}` === screen.address)
  }
  await settled(page)
  // A page that loads late can still be drawing its Back when the network goes quiet.
  let drawn = -1
  await expect.poll(async () => drawn === (drawn = await page.locator(BACKS).count()), { intervals: [300] }).toBe(true)
}

/** The page is drawn, and it is a real one: not "Page not found", and not one that failed to open. */
async function settled(page: Page, what?: string) {
  await expect(page.locator('main').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  for (const title of ['Page not found', "This page couldn't open"]) {
    await expect(page.getByRole('heading', { name: title }), what ?? page.url()).toHaveCount(0)
  }
}

async function pressEveryBack(page: Page, screen: Screen, way: 'address' | 'list', required: boolean) {
  await open(page, screen, way)
  if (required) await expect(page.locator(BACKS).first(), `${screen.name} by ${way} draws a Back`).toBeVisible()
  const count = await page.locator(BACKS).count()
  for (let i = 0; i < count; i++) {
    if (i > 0) await open(page, screen, way)
    const back = page.locator(BACKS).nth(i)
    const words = (await back.getAttribute('aria-label')) ?? (await back.innerText())
    const what = `"${words.trim()}" on ${screen.name}, opened by ${way}`
    const before = page.url()
    await back.click()
    await expect.poll(() => page.url(), { message: `${what} goes somewhere` }).not.toBe(before)
    // Opened by its address, a Back through history returns to the tab as it was before the app.
    if (way === 'address' && page.url() === 'about:blank') continue
    expect(new URL(page.url()).origin, `${what} stays in the app`).toBe(new URL(before).origin)
    await settled(page, what)
  }
}

for (const screen of SCREENS) {
  test.describe(`Back on ${screen.name}`, () => {
    if (screen.role) test.use({ role: screen.role })
    test.beforeEach(async ({ page }) => {
      await screen.mock(page)
    })
    const ways = screen.list ? (['address', 'list'] as const) : (['address'] as const)
    for (const way of ways) {
      test(`by ${way}, on a phone @phone`, async ({ page }) => {
        await pressEveryBack(page, screen, way, true)
      })
      test(`by ${way}, on a computer`, async ({ page }) => {
        await pressEveryBack(page, screen, way, !!screen.computer)
      })
    }
  })
}
