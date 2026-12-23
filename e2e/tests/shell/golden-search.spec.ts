// Search kit golden page (rulebook 5.15): the same steps as the approved
// screen's states: before typing, typed "eth", picked with the arrows, and
// nothing found. Caret in the field, Escape closes, the phone gets the sheet.
import { devices } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

const { defaultBrowserType: _ipad, ...IPAD } = devices['iPad Pro 11 landscape']
const { defaultBrowserType: _phone, ...PHONE } = devices['iPhone 13']

test.describe('Search golden page, desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('before typing, typed, picked, nothing found, closed', async ({ page }) => {
    await page.goto('/dev/golden/search')
    const box = page.getByRole('combobox')
    await expect(box).toBeFocused()
    const results = page.getByRole('listbox', { name: 'Results' })
    await expect(results.getByText('Go to')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Your usual jobs' }).getByRole('link')).toHaveText(['Admit a student', 'Bill students', 'Approve leave'])
    await expect(results.getByText('Recently opened')).toBeVisible()
    if (process.env.GOLDEN_SHOTS) await page.screenshot({ path: `${process.env.GOLDEN_SHOTS}/search-desktop-before.png` })

    await box.fill('eth')
    await expect(results.getByRole('option')).toHaveCount(5)
    await expect(page.getByText('Show all 5 students')).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'results' })).toHaveText('7 results')
    if (process.env.GOLDEN_SHOTS) await page.screenshot({ path: `${process.env.GOLDEN_SHOTS}/search-desktop-typed.png` })

    await box.press('ArrowDown')
    await expect(results.getByRole('option').first()).toHaveAttribute('aria-selected', 'true')
    await box.press('Enter')
    await expect(page.getByText('Owes $4,500, 11 days late. Mother: Sarah Carter.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Take payment' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Open', exact: true })).toBeVisible()
    if (process.env.GOLDEN_SHOTS) await page.screenshot({ path: `${process.env.GOLDEN_SHOTS}/search-desktop-picked.png` })

    await box.fill('zzzq')
    await expect(page.getByText('Nothing called “zzzq”.')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Search' })).toHaveCount(0)
  })
})

for (const [name, use] of [
  ['iPad', IPAD],
  ['phone', PHONE],
] as const) {
  test.describe(`Search golden page, ${name}`, () => {
    test.use(use)

    test('opens with the caret in the field and fits the width', async ({ page }) => {
      await page.goto('/dev/golden/search')
      await expect(page.getByRole('combobox')).toBeFocused()
      await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(name === 'phone' ? 1 : 0)
      await page.getByRole('combobox').fill('eth')
      await expect(page.getByRole('option')).toHaveCount(5)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow).toBeLessThanOrEqual(0)
      if (process.env.GOLDEN_SHOTS) await page.screenshot({ path: `${process.env.GOLDEN_SHOTS}/search-${name}.png` })
    })
  })
}
