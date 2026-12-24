// spec: specs/academics/classrooms.md
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { mockAcademicsApi } from '../../fixtures/academics'

test.describe('Academics classrooms', () => {
  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page)
  })

  test('loads as Classes, with no tab strip @smoke', async ({ page }) => {
    const errors = await collectConsoleErrors(page)
    await page.goto('/academics/classrooms')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    await expect(page.getByText(/could not be loaded|module error/i)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'Classes' })).toBeVisible()
    await expect(page.getByRole('tablist', { name: 'Classrooms tabs' })).toHaveCount(0)
    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })

  test('Grading policies is still reached from Classes, on its tabbed page', async ({ page }) => {
    await page.goto('/academics/classrooms')
    await page.getByRole('link', { name: 'Grading policies' }).click()
    await expect(page).toHaveURL(/tab=policies/)
    await expect(page.getByRole('tablist', { name: 'Classrooms tabs' }).getByRole('tab')).toHaveCount(3)
    await expect(page.getByRole('tabpanel')).toBeVisible()
  })

  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 820, height: 1180 },
  ]) {
    test(`the table's first row is above the fold, and the list never scrolls sideways, at ${viewport.width}×${viewport.height} (S8-06)`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/academics/classrooms')
      const table = page.getByRole('table').first()
      // Rows: the column heads, then grade heads and classes.
      const first = table.getByRole('row').nth(1)
      await expect(first).toBeVisible()
      const box = await first.boundingBox()
      expect(box).not.toBeNull()
      test.info().annotations.push({ type: 'fold', description: `first row bottom ${Math.round(box!.y + box!.height)} of ${viewport.height}` })
      console.log(`fold /academics/classrooms ${viewport.width}x${viewport.height}: first row bottom ${Math.round(box!.y + box!.height)}`)
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height)
      // The old grid had a min-width that scrolled sideways at 820 px.
      const overflow = await table.evaluate((table) => {
        const box = table.parentElement as HTMLElement
        return { table: box.scrollWidth - box.clientWidth, page: document.documentElement.scrollWidth - document.documentElement.clientWidth }
      })
      expect(overflow).toEqual({ table: 0, page: 0 })
    })
  }
})
