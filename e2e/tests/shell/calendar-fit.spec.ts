/**
 * The month fits (Round 4 C-09 / D-2): at 1024 and 1280 px nothing in the
 * toolbar or the weekday headers is cut off, the Saturday column is whole,
 * and no AD date wraps inside its cell. Measured, not eyeballed: an element
 * whose text is wider than its box is truncated.
 */
import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'

/** Texts inside `selector` whose content overflows their box. */
function clipped(page: Page, selector: string): Promise<string[]> {
  return page.locator(selector).evaluateAll((els) =>
    els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => (el.textContent ?? '').trim()),
  )
}

test.describe('calendar month fits @smoke', () => {
  for (const width of [1024, 1280]) {
    test(`nothing is cut off at ${width} px`, async ({ page }) => {
      await freezeSchoolDay(page)
      await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/calendar?view=month')
      const toolbar = page.getByRole('toolbar').first()
      await expect(toolbar.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await clipped(page, '[role="toolbar"] h1, [role="toolbar"] p')).toEqual([])
      expect(await clipped(page, '[role="columnheader"]')).toEqual([])
      // Saturday is a whole column inside the view.
      const sat = page.getByRole('columnheader', { name: 'Saturday' })
      const box = await sat.boundingBox()
      expect(box && box.x + box.width).toBeLessThanOrEqual(width)
      // Each AD date stays on one line: as tall as one line of its text.
      const heights = await page.locator('[data-day] > div > span[aria-hidden]').evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight || '16')),
      )
      expect(Math.max(...heights)).toBeLessThan(1.9)
    })
  }
})
