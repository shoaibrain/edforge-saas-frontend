// Time kit golden page (rulebook 5.9, CL-6): the Calendar head's controls in
// their fixed order, the views as radios, the keys, and the phone's bare head.
import { devices } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

const { defaultBrowserType: _ipad, ...IPAD } = devices['iPad Pro 11 landscape']
const { defaultBrowserType: _phone, ...PHONE } = devices['iPhone 13']

test.describe('Time golden page, desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('views, Schedule and the CL-6 keys', async ({ page }) => {
    await page.goto('/dev/golden/time')
    await expect(page.getByRole('heading', { name: 'Calendar', level: 1 })).toBeVisible()
    await expect(page.getByText('February 8 to 12, 2027')).toBeVisible()
    const views = page.getByRole('radiogroup', { name: 'View' })
    await expect(views.getByRole('radio', { name: 'Week' })).toHaveAttribute('aria-checked', 'true')
    await views.getByRole('radio', { name: 'Month' }).click()
    await expect(page.getByText('February 2027')).toBeVisible()
    await page.locator('body').click({ position: { x: 5, y: 600 } })
    await page.keyboard.press('d')
    await expect(page.getByText('Wednesday, February 10, 2027')).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('[data-golden="time"]')).toHaveAttribute('data-moves', '1')
    await page.keyboard.press('t')
    await expect(page.locator('[data-golden="time"]')).toHaveAttribute('data-moves', '0')
    await page.getByRole('button', { name: 'Schedule' }).click()
    await expect(page.getByRole('button', { name: 'Schedule' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('From today, February 10')).toBeVisible()
    await expect(views.locator('[aria-checked="true"]')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Add an event' })).toBeVisible()
    if (process.env.GOLDEN_SHOTS) await page.screenshot({ path: `${process.env.GOLDEN_SHOTS}/time-desktop.png` })
  })
})

for (const [name, use, controls] of [
  ['iPad', IPAD, true],
  ['phone', PHONE, false],
] as const) {
  test.describe(`Time golden page, ${name}`, () => {
    test.use(use)

    test('Add goes to the dock; the phone keeps only the title and date', async ({ page }) => {
      await page.goto('/dev/golden/time')
      await expect(page.getByRole('heading', { name: 'Calendar', level: 1 })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Add an event' })).toBeHidden()
      await expect(page.getByRole('radiogroup', { name: 'View' })).toBeVisible({ visible: controls })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow).toBeLessThanOrEqual(0)
      if (process.env.GOLDEN_SHOTS) await page.screenshot({ path: `${process.env.GOLDEN_SHOTS}/time-${name}.png` })
    })
  })
}
