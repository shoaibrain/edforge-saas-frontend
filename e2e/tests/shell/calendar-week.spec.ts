/**
 * Week on the bell (FS-20): periods down the left edge, the one toolbar row
 * (lens, Layers, Find) and the grid at 1180 and 1440 px, with the school's
 * bell from the mocked class periods.
 */
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'

test.describe('calendar week on the bell', () => {
  test.use({ role: 'Principal' })

  for (const width of [1180, 1440]) {
    test(`shows periods, the toolbar row and the week at ${width} px`, async ({ page }) => {
      await freezeSchoolDay(page)
      await mockSchoolAtScale(page, 'Principal', { today: SCHOOL_DAY })
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/calendar?view=week')
      const grid = page.getByRole('grid', { name: 'Week' })
      await expect(grid).toBeVisible()
      await expect(grid.getByRole('columnheader')).toHaveCount(8)
      await expect(grid.getByText('Period 1', { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: /Layers/ })).toBeVisible()
      await page.getByRole('button', { name: /Layers/ }).click()
      await expect(page.getByRole('menuitemcheckbox').first()).toBeVisible()
      await page.keyboard.press('Escape')
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      expect(overflow).toBe(false)
    })
  }
})
