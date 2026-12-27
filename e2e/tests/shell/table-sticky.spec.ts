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
      // One search (DK-13): on iPad and phone the dock's search circle is the list's search.
      const search = name === 'desktop' ? toolbar.getByRole('searchbox') : page.getByRole('button', { name: 'Search', exact: true })
      await expect(search).toBeVisible()
      const pane = page.locator('#main-content')
      await pane.evaluate((el) => el.scrollTo({ top: 4000 }))
      await expect.poll(() => pane.evaluate((el) => el.scrollTop)).toBeGreaterThan(3000)
      if (name === 'phone') {
        // A phone's line slides away going down and comes back going up (design 2, #1621).
        await expect.poll(() => toolbar.getAttribute('data-away')).toBe('')
        await pane.evaluate((el) => el.scrollBy({ top: -100 }))
        await expect.poll(() => toolbar.getAttribute('data-away')).toBeNull()
        await expect.poll(() => toolbar.getAttribute('data-stuck')).toBe('')
      } else {
        await expect.poll(() => toolbar.getAttribute('data-ef-band')).toBe('')
      }
      const barH = await pane.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--ef-bar-h')))
      expect(barH).toBeGreaterThan(40)
      await expect.poll(async () => Math.abs((await toolbar.boundingBox())!.y - barH)).toBeLessThanOrEqual(1)
      await expect(search).toBeInViewport()
    })
  })
}
