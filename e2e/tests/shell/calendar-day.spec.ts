/**
 * Day as a wall (FS-20): the one toolbar row under the date menu, and the day
 * at 1180 and 1440 px. The generic mock school has no timetable, so the day
 * says so; the wall itself is covered by the review school's captures.
 */
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'

test.describe('calendar day wall', () => {
  test.use({ role: 'Principal' })

  for (const width of [1180, 1440]) {
    test(`shows the date menu, the toolbar row and an empty day at ${width} px`, async ({ page }) => {
      await freezeSchoolDay(page)
      await mockSchoolAtScale(page, 'Principal', { today: SCHOOL_DAY })
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/calendar?view=day')
      await expect(page.getByRole('button', { name: /Layers/ })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Day', exact: true })).toBeVisible()
      await expect(page.getByText('Nothing on this day')).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      expect(overflow).toBe(false)
    })
  }
})
