// spec: docs/responsiveness-sprint-plan.md (P3 — home on phones)
// seed: e2e/tests/seed.spec.ts
//
// Admin home at 375px: the Get-started guide is a compact card (progress +
// next step), so the attention pill and KPI band land on the first screen;
// the insight widgets are a swipeable rail with pager dots; nothing scrolls
// sideways. Desktop keeps the stacked guide and the 12-column widget grid.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { mockFinanceApi } from '../../fixtures/finance'
import { PHONE, expectNoHorizontalOverflow } from '../../fixtures/sheet'

test.describe('Admin home — phone', () => {
  test.use({ viewport: PHONE })

  test('compact guide, KPIs above the fold, widget rail @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockAcademicsApi(page)
    await mockFinanceApi(page)
    await page.goto('/home')

    const band = page.locator('[role="group"]:has(> [data-state])').first()
    await expect(band).toBeVisible()

    // Guide (shown for this tenant): collapsed, with an expand toggle.
    const next = page.locator('[data-getting-started-next]')
    if (await next.count()) {
      await expect(page.locator('#getting-started-checklist')).toBeHidden()
      const toggle = page.getByRole('button', { name: /Show all \d+ steps/ })
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await toggle.click()
      await expect(page.locator('#getting-started-checklist')).toBeVisible()
      await page.getByRole('button', { name: 'Hide steps' }).click()
    }
    // KPI band starts on the first screen.
    const bandBox = (await band.boundingBox())!
    expect(bandBox.y).toBeLessThan(PHONE.height)

    // Widget rail: one card + a peek, pager dots drive it.
    const rail = page.getByRole('group', { name: 'School insights' })
    await expect(rail).toBeVisible()
    const cards = rail.locator('> section')
    await expect(cards).toHaveCount(4)
    const first = (await cards.nth(0).boundingBox())!
    expect(first.width).toBeLessThan(PHONE.width)
    expect(first.width).toBeGreaterThan(PHONE.width * 0.7)

    const dot2 = page.getByRole('button', { name: 'Show card 2 of 4' })
    await dot2.click()
    await expect(dot2).toHaveAttribute('aria-current', 'true')
    await expect
      .poll(async () => Math.round((await cards.nth(1).boundingBox())!.x))
      .toBeLessThanOrEqual(20)

    // Swiping (scrolling the rail) moves the active dot.
    await rail.evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: 'instant' as ScrollBehavior }))
    await expect(page.getByRole('button', { name: 'Show card 4 of 4' })).toHaveAttribute('aria-current', 'true')

    await expectNoHorizontalOverflow(page)
  })

  test('desktop keeps the widget grid @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: 1280, height: 900 })
    await mockAcademicsApi(page)
    await mockFinanceApi(page)
    await page.goto('/home')
    await expect(page.locator('[role="group"]:has(> [data-state])').first()).toBeVisible()
    await expect(page.locator('[data-widget-rail]')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Show all \d+ steps/ })).toHaveCount(0)
  })
})
