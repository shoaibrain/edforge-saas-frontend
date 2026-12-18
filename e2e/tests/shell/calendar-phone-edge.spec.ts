// HQ QA (#978): on a phone held upright, Calendar's Schedule rows ran under
// the dock's floating Back circle. The locked kit (`dock()`, 17 Dec) gives a
// pushed screen no Back circle: the way back is the bar's "‹ Today", so no
// control floats over the rows at the foot of the screen.

import { test, expect } from '../../fixtures/test'

test.describe('Calendar Schedule on a phone: the way back', () => {
  test.use({ role: 'Principal' })

  test('no Back circle floats over the rows; the bar holds "‹ Today" @phone', async ({ page }) => {
    await page.goto('/calendar')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    const off = (await page.getByRole('heading', { level: 1, name: 'Calendar' }).count()) === 0
    test.skip(off, 'calendarHomes is off for this build')
    await expect(page.getByRole('button', { name: 'Term' })).toHaveAttribute('aria-pressed', 'true')
    test.skip((page.viewportSize()?.height ?? 0) <= 500, 'on its side the tabs show')
    await expect(page.locator('[data-dock] button[aria-label="Back"]')).toHaveCount(0)
    const back = page.locator('[data-back-pill]')
    await expect(back).toHaveText(/Today/)
    const vp = page.viewportSize()!
    const box = (await back.boundingBox())!
    expect(box.y + box.height, 'the way back sits at the top').toBeLessThan(vp.height / 4)
  })
})
