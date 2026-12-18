// Shoaib's review (C4, 18 Dec): on long lists the table's search and filters
// must stay on screen on iPad and phone as on desktop. The toolbar sticks
// right under the top bar (the shell publishes the bar's height as
// --ef-bar-h) and joins its glass band; before, it stuck at the pane's top,
// under the bar, so it looked as if it scrolled away on every device.

import { devices } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

const { defaultBrowserType: _ipad, ...IPAD } = devices['iPad Pro 11']
const { defaultBrowserType: _phone, ...PHONE } = devices['iPhone 13']

for (const [name, use] of [
  ['desktop', { viewport: { width: 1440, height: 900 } }],
  ['iPad', IPAD],
  ['phone', PHONE],
] as const) {
  test.describe(`Table toolbar on a long list, ${name}`, () => {
    test.use(use)

    test('stays under the top bar as the rows scroll', async ({ page }) => {
      await page.goto('/dev/table?state=big')
      const toolbar = page.locator('[data-table-toolbar]').first()
      await expect(toolbar.getByRole('searchbox').or(toolbar.getByRole('textbox')).first()).toBeVisible()
      const pane = page.locator('#main-content')
      await pane.evaluate((el) => el.scrollTo({ top: 4000 }))
      await expect.poll(() => pane.evaluate((el) => el.scrollTop)).toBeGreaterThan(3000)
      await expect.poll(() => toolbar.getAttribute('data-ef-band')).toBe('')
      const barH = await pane.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--ef-bar-h')))
      expect(barH).toBeGreaterThan(40)
      const box = await toolbar.boundingBox()
      expect(Math.abs(box!.y - barH)).toBeLessThanOrEqual(1)
      await expect(toolbar.getByRole('searchbox').or(toolbar.getByRole('textbox')).first()).toBeInViewport()
    })
  })
}
