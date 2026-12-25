// spec: Academics setup SET-B4 (#990)
// seed: e2e/tests/seed.spec.ts
//
// Grades and classes at /academics/setup/classes: the school's grades by
// stage with their classrooms (@smoke). Mocked with page.route, never a live
// tenant. Written, not run (GitHub Actions is refused).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

async function mockClasses(page: Page) {
  await page.route(`**/api/schools/${E2E_TENANT.schoolId}`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { schoolId: E2E_TENANT.schoolId, schoolName: 'E2E School', enabledGradeLevels: ['NUR', '1', '11'], gradeLevelLabels: {} } })
      : route.fallback(),
  )
  await page.route('**/api/schools/*/academic-years/current', (route) =>
    route.fulfill({ json: { yearId: 'year-2083', name: '2083', status: 'active', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' } }),
  )
  await page.route('**/api/academics/courses**', (route) =>
    route.fulfill({ json: { items: [{ courseId: 'c-nur', gradeLevels: ['NUR'] }, { courseId: 'c-1', gradeLevels: ['1'] }], hasMore: false } }),
  )
  await page.route('**/api/academics/sections/summary**', (route) =>
    route.fulfill({
      json: {
        schoolId: E2E_TENANT.schoolId,
        date: '2026-12-01',
        termId: null,
        items: [
          { sectionId: 's-na', sectionName: 'Nursery A', sectionNumber: 'A', courseId: 'c-nur', primaryTeacherId: 't-1', studentCount: 21, attendance: { recordedCount: 0, byStatus: {}, state: 'not_started' }, gradebook: null },
          { sectionId: 's-1a', sectionName: 'Grade 1 A', sectionNumber: 'A', courseId: 'c-1', studentCount: 27, attendance: { recordedCount: 0, byStatus: {}, state: 'not_started' }, gradebook: null },
        ],
      },
    }),
  )
  await page.route('**/api/schools/*/shift-profile**', (route) =>
    route.fulfill({ json: { date: '2026-12-01', classification: 'regular', isInstructionalDay: true, dayOfWeek: 'Tuesday', reason: 'regular', bell: null, gradeBells: [] } }),
  )
  await page.route('**/api/schools/*/bell-schedules', (route) => route.fulfill({ json: { items: [], hasMore: false } }))
}

test.describe('Grades and classes — principal', () => {
  test.use({ role: 'Principal' })

  test('the settings page opens a grade and comes back @smoke', async ({ page }) => {
    await mockClasses(page)
    await page.goto('/academics/setup/classes')
    await page.getByRole('link', { name: /Nursery/ }).first().click()
    await expect(page).toHaveURL(/grade=NUR/)
    await page.goBack()
    await expect(page.getByText(/The school teaches/)).toBeVisible()
    await page.screenshot({ path: '/tmp/grades-desk.png', fullPage: true })
  })

  test('classes page lists grades @smoke', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await mockClasses(page)
    await page.goto('/academics/setup/classes?manage=true')
    await expect(page.getByRole('heading', { level: 1, name: 'Grades and classes' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: /Early years/ })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: /Primary/ })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: /Higher secondary/ })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Grade 1 A, 27 students, needs a class teacher' })).toBeVisible()
    await expect(page.getByRole('complementary', { name: '2 to check' })).toBeVisible()
  })
})
