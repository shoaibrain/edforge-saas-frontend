// spec: specs/shell/home-dashboard.md
// seed: e2e/tests/seed.spec.ts

import { test, expect } from '../../fixtures/test'
import { mockFamilyDay } from '../../fixtures/family'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { turnMessagingOn } from '../../fixtures/network'

test.describe('Today on a desktop', () => {
  test('opens on the title and the usual jobs @smoke', async ({ page }) => {
    await page.goto('/home')
    // The approved Today: one title and the usual jobs over the school day. It has no band of figure cards.
    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Your usual jobs' })).toBeVisible()
  })

  test('Today renders without console errors', async ({ page }) => {
    const errors = await collectConsoleErrors(page)
    await page.goto('/home')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Your usual jobs' })).toBeVisible()
    // External resources (fonts/CDNs) are unreachable in sandboxed E2E
    // environments — only application errors are the gate here.
    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })
})

test.describe('Role-flavored home — Student', () => {
  test.use({ role: 'Student' })

  test('Student lands on the student portal home', async ({ page }) => {
    await page.goto('/home')
    // The approved student sidebar holds Today, Calendar and Settings; no school places.
    const links = page.getByRole('complementary', { name: 'Navigation', exact: true }).getByRole('link')
    await expect(links).toHaveText(['Today', 'Calendar', 'Settings'])
  })

  test('a student’s day: Today, then their attendance and grades', async ({ page }) => {
    await mockFamilyDay(page)
    await page.goto('/home')
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
    await expect(main.getByRole('region', { name: 'Your day' }).getByRole('link', { name: /Period 2 Mathematics Room 8/ })).toBeVisible()
    await expect(main.getByRole('region', { name: 'Coming up' }).getByRole('link', { name: /Algebra worksheet/ })).toBeVisible()

    // "See all" under Latest scores is the student's way to marks and attendance.
    await main.getByRole('region', { name: 'Latest scores' }).getByRole('link', { name: 'See all' }).first().click()
    await expect(page).toHaveURL(/\/student-portal$/)
    await expect(main.getByRole('heading', { level: 1, name: 'Hi, Aarav.' })).toBeVisible()
    const record = main.getByRole('region', { name: 'Your record' })
    await expect(record).toContainText(/GPA\s*3\.60 \/ 4\.00/)
    await expect(record).toContainText(/Attendance\s*94%/)
  })
})

test.describe('Role-flavored home — Parent', () => {
  test.use({ role: 'Parent' })

  test('a parent’s Today is at /home, with their children on it', async ({ page }) => {
    await turnMessagingOn(page)
    await page.goto('/home')
    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
    await expect(page).toHaveURL(/\/home$/)
    const links = page.getByRole('complementary', { name: 'Navigation', exact: true }).getByRole('link')
    await expect(links).toHaveText(['Today', 'Fees', 'Messages', 'Calendar', 'Settings'])
  })

  test('a parent’s day: Today, then Fees, then the bill that is due', async ({ page }) => {
    await mockFamilyDay(page)
    await page.goto('/home')
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
    const child = main.getByRole('region', { name: 'Aarav' })
    await expect(child.getByRole('listitem').filter({ hasText: '1 assignment due Thursday' })).toBeVisible()
    await expect(child.getByText('NPR 5,000 due')).toBeVisible()

    await child.getByRole('link', { name: 'See fees' }).click()
    await expect(page).toHaveURL(/\/parent-portal\/fees\?child=stu-aarav$/)
    await expect(main.getByRole('heading', { name: 'Fee Payments' })).toBeVisible()

    await main.getByRole('button', { name: /INV-2083-0007/ }).click()
    await expect(main.getByRole('heading', { name: /INV-2083-0007/ })).toBeVisible()
    await expect(main.getByRole('cell', { name: 'Tuition Fee' })).toBeVisible()
    await expect(main.getByText(/at the school office/)).toBeVisible()
  })
})
