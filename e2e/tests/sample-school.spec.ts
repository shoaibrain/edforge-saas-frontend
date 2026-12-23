// spec: G-4 (frontend build plan, Sprint 0): the US sample school in the harness.
// fixture: e2e/fixtures/sample-school.ts (generated from the approved design's data file)
//
// The real app opens on Alder Ridge School: the staff directory lists its people, Students lists
// its children with Ethan Carter in Grade 8 B, and no Nepal value (rupees, Bikram Sambat dates,
// Nepali digits) reaches the page. The figures come from the app's own reads of the fixture.

import { test, expect } from '../fixtures/test'
import { mockSampleSchool } from '../fixtures/sample-school'
import { SAMPLE } from '../../test-utils/fixtures/sample-school'

test.use({ role: 'TenantAdmin' })

const NEPAL = /रु|Rs\.?\s?\d|NPR|Poush|Magh|[०-९]|२०८/

test.beforeEach(async ({ page }) => {
  await mockSampleSchool(page, { persona: 'admin' })
})

test('the staff directory lists the sample school\u2019s staff', async ({ page }) => {
  await page.goto('/people/staff')
  const main = page.locator('main').first()
  await expect(main.getByText('Claire Greene').first()).toBeVisible({ timeout: 30_000 })
  await expect(main.getByText('Margaret Whitfield').first()).toBeVisible()
  await expect(main).not.toContainText(NEPAL)
})

test('Students lists the sample school\u2019s children', async ({ page }) => {
  await page.goto('/academics/students')
  const main = page.locator('main').first()
  const ethan = SAMPLE.students.find((s) => s.studentNumber === 'SR 2024-0412')!
  await main.getByRole('searchbox').first().fill(ethan.lastName).catch(() => undefined)
  await expect(main.getByText(`${ethan.firstName} ${ethan.lastName}`).first()).toBeVisible({ timeout: 30_000 })
  await expect(main).not.toContainText(NEPAL)
})

test('the signed-in person and the school are the sample school\u2019s', async ({ page }) => {
  await page.goto('/home')
  await expect(page.getByText(SAMPLE.school.name).first()).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('body')).not.toContainText(/Scoggins|Janata|Kathmandu/)
})
