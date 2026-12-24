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
    // A glyph lead sits in the kit's round 28px tile, text-secondary on background-tertiary (.k-rc .k-tile).
    const tile = page.getByRole('link', { name: 'Grade 9 B' }).locator('span').first()
    const look = await tile.evaluate((e) => {
      const probe = document.createElement('i')
      probe.style.color = 'rgb(var(--text-secondary))'
      probe.style.backgroundColor = 'rgb(var(--background-tertiary))'
      document.body.append(probe)
      const want = getComputedStyle(probe)
      const c = getComputedStyle(e)
      const out = { size: `${c.width} ${c.height}`, round: parseFloat(c.borderRadius) >= 14, ink: c.color === want.color, ground: c.backgroundColor === want.backgroundColor, icon: getComputedStyle(e.querySelector('svg')!).width }
      probe.remove()
      return out
    })
    expect(look).toEqual({ size: '28px 28px', round: true, ink: true, ground: true, icon: '16px' })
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

    await box.fill('ethan')
    await expect(page.getByRole('status').filter({ hasText: 'results' })).toHaveText('3 results')
    await expect(results.getByRole('option')).toHaveCount(3)
    await expect(page.getByText('Owes $4,500, 11 days late. Mother: Sarah Carter.')).toBeVisible()
    await expect(results.getByText('Parents')).toBeVisible()
    await expect(page.getByText('Ethan’s mother · (970) •••-0112')).toHaveAttribute('data-clarity-mask', 'true')
    await expect(results.getByText('Ethan Carter, January tuition')).toBeVisible()
    await expect(results.locator('[aria-selected="true"]')).toHaveCount(1)
    if (process.env.GOLDEN_SHOTS) await page.screenshot({ path: `${process.env.GOLDEN_SHOTS}/search-desktop-ethan.png` })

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
