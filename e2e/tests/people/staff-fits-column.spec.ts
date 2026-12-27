// The staff directory stays inside its column beside the desktop sidebar (live UAT F-L1): a teacher
// with many classes wraps the Classes cell instead of pushing Today and Last seen past the edge.

import { test, expect } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'

for (const width of [1024, 1180])
  test.describe(`at ${width}px with the sidebar`, () => {
    test.use({ role: 'TenantAdmin', viewport: { width, height: 900 } })

    test('a long class list wraps and the grid fits its column', async ({ page }) => {
      await mockSampleSchool(page, { persona: 'admin' })
      await page.goto('/people/staff')
      const grid = page.getByRole('grid').first()
      await expect(grid.locator('tbody tr').first()).toBeVisible({ timeout: 30_000 })
      const fit = await grid.evaluate((t) => {
        const classes = [...t.querySelectorAll('thead th')].findIndex((h) => h.textContent?.trim() === 'Classes')
        const cell = t.querySelector(`tbody tr td:nth-child(${classes + 1}) span`) as HTMLElement
        cell.textContent = '6 A, 6 B, 6 C, 7 A, 7 B, 7 C, 8 A, 8 B, 8 C, 9 A, 9 B, 9 C, 10 A, 10 B'
        let box = t.parentElement!
        while (getComputedStyle(box).display === 'contents') box = box.parentElement!
        return { grid: t.getBoundingClientRect().width, column: box.clientWidth }
      })
      expect(fit.grid).toBeLessThanOrEqual(fit.column + 1)
    })
  })
