// spec: specs/academics/students.md
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { mockAcademicsApi } from '../../fixtures/academics'

test.describe('Academics students', () => {
  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page)
  })

  test('students list renders the seeded roster @smoke', async ({ page }) => {
    const errors = await collectConsoleErrors(page)
    await page.goto('/academics/students')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(/could not be loaded|module error|try again/i)).toHaveCount(0)
    // Seeded student surfaces somewhere in the page (table row).
    await expect(page.getByText('Aarav Sharma').first()).toBeVisible({ timeout: 30_000 })
    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })
  test('the preset and the search go in the address and add no read (AC-03, #1290)', async ({ page }) => {
    // Sixty students, so the rows are virtual. The ids are UUIDs, as `?sel=` takes only those.
    const roster = Array.from({ length: 60 }, (_, i) => {
      const n = String(i + 1).padStart(3, '0')
      const id = `00000000-0000-4000-8000-000000000${n}`
      return { id, studentId: id, firstName: `Student${n}`, lastName: 'Test', fullName: `Student${n} Test`, gradeLevel: '9', currentGradeLevel: '9', status: 'active', studentNumber: n, guardians: [{ guardianId: `g${n}`, firstName: 'Guardian', lastName: 'Test', relationship: 'mother', phone: '9841000000', isPrimary: true }] }
    })
    await mockAcademicsApi(page, { students: roster })
    const limits: string[] = []
    page.on('request', (req) => {
      const url = new URL(req.url())
      if (url.pathname.endsWith('/academics/students')) limits.push(url.searchParams.get('limit') ?? '')
    })
    await page.goto('/academics/students')
    const grid = page.getByRole('grid', { name: 'Students' })
    await expect(grid.locator('[data-row-id]').first()).toBeVisible({ timeout: 30_000 })
    // The roster is read whole, 500 a read, and filtered on the device.
    expect(limits).toContain('500')
    const reads = limits.length

    await page.getByRole('button', { name: /^Active/ }).click()
    await expect(page).toHaveURL(/[?&]show=active/)
    await page.getByRole('searchbox', { name: 'Search students' }).fill('Student007')
    await expect(page).toHaveURL(/[?&]q=Student007/)
    await expect(grid.locator('[data-row-id]')).toHaveCount(1)
    expect(limits.length).toBe(reads)
  })

  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 820, height: 1180 },
  ]) {
    test(`the first student row is above the fold at ${viewport.width}×${viewport.height} (S8-02)`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/academics/students')
      const first = page.locator('[data-row-id]').first()
      await expect(first).toBeVisible({ timeout: 30_000 })
      const box = await first.boundingBox()
      expect(box).not.toBeNull()
      test.info().annotations.push({ type: 'fold', description: `first row bottom ${Math.round(box!.y + box!.height)} of ${viewport.height}` })
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height)
    })
  }
})

test.describe('Academics students — empty state', () => {
  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page, { empty: true })
  })

  test('renders cleanly with no students', async ({ page }) => {
    await page.goto('/academics/students')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(/could not be loaded|module error/i)).toHaveCount(0)
    // No roster names present.
    await expect(page.getByText('Aarav Sharma')).toHaveCount(0)
  })
})
