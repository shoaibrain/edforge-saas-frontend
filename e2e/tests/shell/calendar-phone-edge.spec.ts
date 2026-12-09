// HQ QA (#978): on a phone held upright, Calendar's Schedule rows ran under
// the dock's floating Back circle, and the bottom row's weekday showed
// through beside it. The rows now fade out under the circle (a scroll-edge
// fade over the bottom of the screen, under the dock), and the list's end
// still scrolls clear of it.

import { test, expect } from '../../fixtures/test'

test.describe('Calendar Schedule on a phone: Back circle', () => {
  test.use({ role: 'Principal' })

  test('the rows fade out under the Back circle @phone', async ({ page }) => {
    await page.goto('/calendar')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    const off = (await page.getByRole('heading', { level: 1, name: 'Calendar' }).count()) === 0
    test.skip(off, 'calendarHomes is off for this build')
    await expect(page.getByRole('button', { name: 'Schedule' })).toHaveAttribute('aria-pressed', 'true')
    test.skip((page.viewportSize()?.height ?? 0) <= 500, 'on its side the tabs show and there is no Back circle')
    const back = page.locator('[data-dock="pushed"]').getByRole('button', { name: 'Back', exact: true })
    await expect(back).toBeVisible()
    const edge = page.locator('[data-scroll-edge]')
    await expect(edge).toBeVisible()
    const [b, e] = [(await back.boundingBox())!, (await edge.boundingBox())!]
    // The fade covers the whole width from above the circle down to the screen's bottom edge.
    expect(e.y).toBeLessThan(b.y)
    const vp = page.viewportSize()!
    expect(Math.round(e.y + e.height)).toBe(vp.height)
    expect(Math.round(e.width)).toBe(vp.width)
    // It sits under the dock, so the circle stays on top and takes the tap.
    await back.click({ trial: true })
  })
})
