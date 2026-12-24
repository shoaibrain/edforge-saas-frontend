// Overview kit golden page (rulebook 5.1): renders on every device without
// overflow, the now row is marked for screen readers, and the side column
// follows the day on a phone.
import { devices } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

const { defaultBrowserType: _ipad, ...IPAD } = devices['iPad Pro 11']
const { defaultBrowserType: _phone, ...PHONE } = devices['iPhone 13']

for (const [name, use] of [
  ['desktop', { viewport: { width: 1440, height: 900 } }],
  ['iPad', IPAD],
  ['phone', PHONE],
] as const) {
  test.describe(`Overview golden page, ${name}`, () => {
    test.use(use)

    test('draws the day and what has no hour', async ({ page }) => {
      await page.goto('/dev/golden/overview')
      await expect(page.getByRole('heading', { name: '412 of 438 students are in' })).toBeVisible()
      await expect(page.getByText(', now')).toBeAttached()
      await expect(page.getByRole('region', { name: 'Not on the clock' })).toBeVisible()
      const face = (h: string) =>
        page.getByRole('heading', { name: h }).evaluate((e) => {
          const c = getComputedStyle(e)
          return `${c.fontFamily.split(',')[0]} ${c.fontWeight} ${c.fontVariationSettings}`
        })
      expect(await face('412 of 438 students are in')).toBe('"Anek Latin" 650 "wdth" 88')
      expect(await face('Not on the clock')).toBe('"Anek Latin" 600 "wdth" 88')
      if (name === 'desktop') {
        // .ef-job turns tint-ink on hover (kit/bundle.css); the shell once held an unlayered text-primary that beat it.
        const chip = page.getByRole('link', { name: 'Admit a student' })
        await chip.hover()
        await expect.poll(() => chip.evaluate((e) => getComputedStyle(e).color)).toBe('rgb(31, 79, 86)')
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow).toBeLessThanOrEqual(0)
      if (process.env.GOLDEN_SHOTS) await page.screenshot({ path: `${process.env.GOLDEN_SHOTS}/overview-${name}.png`, fullPage: true })
    })
  })
}
