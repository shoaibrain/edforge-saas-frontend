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

  test("school day shows today's shifts @smoke", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await mockDay(page)
    await page.goto('/academics/setup/day')
    await expect(page.getByRole('heading', { level: 1, name: 'School day' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Morning shift' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'School day (fallback)' })).toBeVisible()
    await expect(page.getByText('School default')).toBeVisible()
    const shifts = page.getByRole('complementary', { name: 'Shifts' })
    await expect(shifts.getByRole('link', { name: 'Edit Day shift' })).toContainText('Default')
    await expect(shifts.getByRole('link', { name: 'Edit Morning shift' })).toBeVisible()
  })
})
