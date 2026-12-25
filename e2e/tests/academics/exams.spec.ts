// spec: specs/academics/exams.md
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { mockAcademicsApi } from '../../fixtures/academics'
import { mockExamsApi } from '../../fixtures/exams'

test.describe('Academics exams', () => {
  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page)
  })

  test('loads the exams module without console errors', async ({ page }) => {
    const errors = await collectConsoleErrors(page)
    await page.goto('/academics/exams')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    await expect(page.getByText(/could not be loaded|module error/i)).toHaveCount(0)
    // AY + exam-pattern are mocked, so the no-active-year gate should NOT show.
    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })
})

test.describe('Academics exams list (S8-07)', () => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 820, height: 1180 },
  ]) {
    test(`the first exam row is above the fold at ${viewport.width}×${viewport.height}`, async ({ page }) => {
      await mockAcademicsApi(page)
      await mockExamsApi(page)
      await page.setViewportSize(viewport)
      await page.goto('/academics/exams')
      const first = page.getByRole('region', { name: 'Exams', exact: true }).getByRole('link').first()
      await expect(first).toBeVisible()
      const box = await first.boundingBox()
      expect(box).not.toBeNull()
      test.info().annotations.push({ type: 'fold', description: `first row bottom ${Math.round(box!.y + box!.height)} of ${viewport.height}` })
      console.log(`fold /academics/exams ${viewport.width}x${viewport.height}: first row bottom ${Math.round(box!.y + box!.height)}`)
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height)
    })
  }
})
