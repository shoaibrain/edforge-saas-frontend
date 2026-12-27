// spec: Academics setup SET-B5 (#990)
// seed: e2e/tests/seed.spec.ts
//
// School day at /academics/setup/day: today's shifts side by side, with the
// shift cards (@smoke). Mocked with page.route, never a live tenant.
// Written, not run (GitHub Actions is refused).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const period = (name: string, startTime: string, endTime: string, order: number) => ({
  classPeriodId: null,
  name,
  startTime,
  endTime,
  periodType: 'instructional',
  isAcademic: true,
  order,
})

const classPeriod = (classPeriodName: string, startTime: string, endTime: string, periodNumber: number) => ({
  classPeriodName,
  startTime,
  endTime,
  periodNumber,
  periodType: 'instructional',
  durationMinutes: 60,
  isAcademic: true,
})

const bell = (over: Record<string, unknown>) => ({
  schoolId: E2E_TENANT.schoolId,
  tenantId: 'e2e',
  totalInstructionalTime: 240,
  effectiveDate: '2026-01-01',
  isActive: true,
  isDefault: false,
  dayType: 'regular',
  periodCount: 2,
  instructionalPeriodCount: 2,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  ...over,
})

async function mockDay(page: Page) {
  await page.route(`**/api/schools/${E2E_TENANT.schoolId}`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { schoolId: E2E_TENANT.schoolId, schoolName: 'E2E School', enabledGradeLevels: ['NUR', '1'], gradeLevelLabels: {} } })
      : route.fallback(),
  )
  await page.route('**/api/schools/*/shift-profile**', (route) =>
    route.fulfill({
      json: {
        date: '2026-12-01',
        classification: 'regular',
        isInstructionalDay: true,
        dayOfWeek: 'Tuesday',
        reason: 'regular',
        bell: { bellScheduleId: 'bell-day', name: 'Day shift', dayType: 'regular', source: 'effective_default', periods: [period('Period 1', '10:00', '12:00', 1), period('Period 2', '12:00', '16:00', 2)] },
        gradeBells: [
          {
            gradeLevels: ['NUR'],
            bell: { bellScheduleId: 'bell-morning', name: 'Morning shift', dayType: 'regular', source: 'effective_default', periods: [period('Period 1', '06:00', '08:00', 1), period('Period 2', '08:00', '10:30', 2)] },
          },
        ],
      },
    }),
  )
  await page.route('**/api/schools/*/bell-schedules', (route) =>
    route.fulfill({
      json: {
        items: [
          bell({ bellScheduleId: 'bell-morning', bellScheduleName: 'Morning shift', startTime: '06:00', endTime: '10:30', gradeLevels: ['NUR'], classPeriods: [classPeriod('Period 1', '06:00', '08:00', 1), classPeriod('Period 2', '08:00', '10:30', 2)] }),
          bell({ bellScheduleId: 'bell-day', bellScheduleName: 'Day shift', startTime: '10:00', endTime: '16:00', isDefault: true, classPeriods: [classPeriod('Period 1', '10:00', '12:00', 1), classPeriod('Period 2', '12:00', '16:00', 2)] }),
        ],
        hasMore: false,
      },
    }),
  )
}

test.describe('School day — principal', () => {
  test.use({ role: 'Principal' })

  test('the settings page opens a shift and comes back', async ({ page }) => {
    await mockDay(page)
    await page.goto('/academics/setup/day')
    await expect(page.getByRole('heading', { level: 2, name: 'The bell' })).toBeVisible()
    await page.screenshot({ path: '/tmp/day-desk.png', fullPage: true })
    await page.locator('a[href*="shift="]').first().click()
    await expect(page).toHaveURL(/shift=/)
    await page.goBack()
    await expect(page.getByRole('heading', { level: 2, name: 'The bell' })).toBeVisible()
  })

  test("school day shows today's shifts @smoke", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await mockDay(page)
    await page.goto('/academics/setup/day?manage=true')
    await expect(page.getByRole('heading', { level: 1, name: 'School day' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Morning shift' })).toBeVisible()
    // The fallback bell keeps its own name, with the fallback note (#1246).
    await expect(page.getByRole('list', { name: 'Day shift (fallback)' })).toBeVisible()
    await expect(page.getByText('School default')).toBeVisible()
    const shifts = page.getByRole('complementary', { name: 'Shifts' })
    await expect(shifts.getByRole('link', { name: 'Edit Day shift' })).toContainText('Default')
    await expect(shifts.getByRole('link', { name: 'Edit Morning shift' })).toBeVisible()
  })
})

test.describe('School day on a phone — principal', () => {
  test.use({ role: 'Principal' })

  test('School hours is one quiet row after the shifts, read by a principal; a shift opens its form @phone', async ({ page }) => {
    await mockDay(page)
    await page.route('**/api/schools/*/configuration', (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: { startTime: '10:00', endTime: '16:00', periodDuration: 45 } }) : route.fallback(),
    )
    await page.goto('/academics/setup/day?manage=true')
    const shifts = page.getByText('Shifts', { exact: true })
    const hours = page.getByText('School hours', { exact: true })
    await expect(shifts).toBeVisible({ timeout: 20_000 })
    await expect(hours).toBeVisible()
    // The server lets only an admin write the school's hours, so the row does not open for a principal.
    await expect(page.getByRole('button', { name: /School hours/ })).toHaveCount(0)
    const [a, b] = await Promise.all([shifts.boundingBox(), hours.boundingBox()])
    expect(b!.y).toBeGreaterThan(a!.y)
    await page.goto('/academics/setup/day?manage=true&shift=new')
    await expect(page.getByRole('textbox', { name: 'Name' })).toBeVisible()
    await expect(page.getByText('Starts on', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: /^Nursery/ }).click()
    await expect(page.getByLabel('Starts', { exact: true })).toBeVisible()
  })
})

test.describe('School day on a phone — teacher (read only)', () => {
  test.use({ role: 'Teacher' })

  test('no Add shift, no hours editing, and shifts are not links @phone', async ({ page }) => {
    await mockDay(page)
    await page.goto('/academics/setup/day?manage=true')
    await expect(page.getByText('Morning shift').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add shift' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /School hours/ })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /Morning shift/ })).toHaveCount(0)
  })
})
