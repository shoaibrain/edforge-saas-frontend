/**
 * The month fits (Round 4 C-09 / D-2): at 1024 and 1280 px nothing in a weekday
 * head is cut off and the last column is whole. Measured, not eyeballed.
 */
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'
import { expectNoHorizontalOverflow } from '../../fixtures/hig'

test.describe('calendar month fits @smoke', () => {
  for (const width of [1024, 1280]) {
    test(`nothing is cut off at ${width} px`, async ({ page }) => {
      await freezeSchoolDay(page)
      await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/calendar?view=month')
      await expect(page.locator('[data-unit="shell-calendar-month"]')).toBeVisible()
      const heads = page.locator('[data-unit="shell-calendar-month"] [role="group"] > div:first-child > span')
      await expect(heads.last()).toBeVisible()
      expect(await heads.evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))).toEqual([])
      const box = await heads.last().boundingBox()
      expect(box && box.x + box.width).toBeLessThanOrEqual(width)
      await expectNoHorizontalOverflow(page)
    })
  }
})
