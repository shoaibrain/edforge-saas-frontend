// spec: #717 calendar plan PD-01, PD-02 (§3.3, §10.1)
// seed: e2e/tests/seed.spec.ts
//
// Periods and bells at /academics/setup/periods, behind calendarHomes (the e2e
// dev server turns it on through VITE_CALENDAR_UI_FLAG_OVERRIDES). Read only:
// one list per period set with "Upper P3" naming, school hours from the sets,
// a possible overlap in words, no table and no sideways scroll at 390 and 360.
// The old ?step=day link lands here. Written, not run (GitHub Actions is
// refused).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow } from '../../fixtures/sheet'
import { expectNoTable, expectTapTargets } from '../../fixtures/hig'

let id = 0
const period = (periodSet: string, classPeriodName: string, startTime: string, endTime: string, periodType = 'instructional') => ({
  periodId: `p-${++id}`,
  schoolId: 'school',
  tenantId: 'tenant',
  classPeriodName,
  startTime,
  endTime,
  durationMinutes: 0,
  sortOrder: id,
  periodType,
  periodSet,
  isAcademic: periodType === 'instructional',
  createdAt: '2026-04-14T00:00:00Z',
  updatedAt: '2026-04-14T00:00:00Z',
})

const PERIODS = [
  period('Upper', 'Period 1', '10:00', '10:45'),
  period('Upper', 'Period 2', '10:45', '11:30'),
  period('Upper', 'Recess', '11:30', '11:45', 'recess'),
  period('Upper', 'Period 3', '11:45', '12:30'),
  period('Upper', 'Period 4', '12:30', '13:15'),
  period('Upper', 'Lunch', '13:15', '13:45', 'lunch'),
  period('Upper', 'Period 5', '13:45', '16:00'),
  period('Lower', 'Period 1', '10:00', '10:45'),
  period('Lower', 'Period 2', '10:45', '11:30'),
  period('Lower', 'Recess', '11:30', '11:35', 'recess'),
  period('Lower', 'Period 3', '11:35', '12:15'),
  period('Lower', 'Period 4', '12:15', '14:30'),
]

async function mockPeriods(page: Page) {
  await page.route('**/api/schools/*/class-periods', (route) => route.fulfill({ json: { items: PERIODS, hasMore: false } }))
  await page.route('**/api/schools/*/bell-schedules', (route) => route.fulfill({ json: { items: [], hasMore: false } }))
}

test.describe('Periods and bells on phones — principal', () => {
  test.use({ role: 'Principal' })

  for (const width of [390, 360]) {
    test(`one list per set, Upper P3 named with its set, no sideways scroll at ${width} @phone`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await mockPeriods(page)
      await page.goto('/academics/setup/periods')
      await expect(page.getByRole('heading', { level: 1, name: 'Periods and bells' })).toBeVisible()
      await expect(page.getByText(/School hours 10:00 to 4:00/)).toBeVisible()
      await expect(page.getByRole('heading', { level: 2, name: 'Lower' })).toBeVisible()
      await expect(page.getByRole('heading', { level: 2, name: 'Upper' })).toBeVisible()
      await expect(page.getByText('Upper P3', { exact: true })).toBeVisible()
      await expect(page.getByText('Lower P3 (11:35 to 12:15) and Upper P3 (11:45 to 12:30) share time')).toBeVisible()
      await expect(page.getByText('Possible overlap', { exact: true })).toBeVisible()
      await expectNoTable(page)
      await expectNoHorizontalOverflow(page)
      await expectTapTargets(page.getByRole('button', { name: /Edit in the old planner/ }))
    })
  }
})

test.describe('Periods and bells — teacher', () => {
  test.use({ role: 'Teacher' })

  test('a teacher is told the periods are not theirs to change @phone', async ({ page }) => {
    await mockPeriods(page)
    await page.goto('/academics/setup/periods')
    await expect(page.getByText(/can't change this school's periods/)).toBeVisible()
  })
})

test.describe('Old school day link (QA-01)', () => {
  test.use({ role: 'TenantAdmin' })

  test('/settings/school/year?step=day lands on Periods and bells', async ({ page }) => {
    await mockPeriods(page)
    await page.goto('/settings/school/year?step=day')
    await expect(page).toHaveURL(/\/academics\/setup\/periods$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Periods and bells' })).toBeVisible()
  })

  test('Edit in the old planner still reaches the school day step', async ({ page }) => {
    await mockPeriods(page)
    await page.goto('/academics/setup/periods')
    await page.getByRole('button', { name: 'Edit in the old planner' }).click()
    await expect(page).toHaveURL(/\/settings\/school\/year\?step=day$/)
  })

  test('Academics › Setup lists Periods and bells after School year', async ({ page }) => {
    await mockPeriods(page)
    await page.goto('/academics/setup/periods')
    const nav = page.getByRole('navigation', { name: 'Sidebar navigation' })
    await expect(nav.getByRole('link', { name: 'Periods and bells' })).toHaveAttribute('href', '/academics/setup/periods')
  })
})
