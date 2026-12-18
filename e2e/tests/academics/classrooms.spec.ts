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

  test('loads as one Classes table, with no tab bar @smoke', async ({ page }) => {
    const errors = await collectConsoleErrors(page)
    await page.goto('/academics/classrooms')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    await expect(page.getByText(/could not be loaded|module error/i)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'Classes' })).toBeVisible()
    await expect(page.getByRole('grid', { name: 'Classes' })).toBeVisible()
    // Attendance moved to the Overview register and each class, the gradebook to Enter marks (AC-07).
    await expect(page.getByRole('tab', { name: /Gradebook|Attendance/ })).toHaveCount(0)
    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })

  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 820, height: 1180 },
  ]) {
    test(`the table's first row is above the fold, and the list never scrolls sideways, at ${viewport.width}×${viewport.height} (S8-06)`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/academics/classrooms')
      const first = page.getByRole('grid', { name: 'Classes' }).locator('tr[data-row-id]').first()
      await expect(first).toBeVisible()
      const box = await first.boundingBox()
      expect(box).not.toBeNull()
      test.info().annotations.push({ type: 'fold', description: `first row bottom ${Math.round(box!.y + box!.height)} of ${viewport.height}` })
      console.log(`fold /academics/classrooms ${viewport.width}x${viewport.height}: first row bottom ${Math.round(box!.y + box!.height)}`)
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height)
      // The old grid had a min-width that scrolled sideways at 820 px.
      const overflow = await page.getByRole('grid', { name: 'Classes' }).evaluate((table) => {
        const box = table.parentElement as HTMLElement
        return { table: box.scrollWidth - box.clientWidth, page: document.documentElement.scrollWidth - document.documentElement.clientWidth }
      })
      expect(overflow).toEqual({ table: 0, page: 0 })
    })
  }
})
