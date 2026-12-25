// The Overview kit's task card against shell kit.css .tc: the display face on
// both headings, the figure smaller on a phone, and the raised card shadow.
import { devices } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

const { defaultBrowserType: _phone, ...PHONE } = devices['iPhone 13']

for (const [name, use] of [
  ['desktop', { viewport: { width: 1440, height: 900 } }],
  ['phone', PHONE],
] as const) {
  test.describe(`Overview task card, ${name}`, () => {
    test.use(use)

    test('draws the kit card', async ({ page }) => {
      await page.goto('/dev/golden/overview-task')
      const look = (h: string) =>
        page.getByRole('heading', { name: h }).evaluate((e) => {
          const c = getComputedStyle(e)
          return `${c.fontFamily.split(',')[0]} ${c.fontWeight} ${c.fontVariationSettings} ${c.fontSize}/${c.lineHeight} ${c.letterSpacing}`
        })
      expect(await look('Winter term exams start in 2 days')).toBe('"Anek Latin" 650 "wdth" 88 22px/28px normal')
      expect(await look('412 of 438 students are in')).toBe(name === 'phone' ? '"Anek Latin" 650 "wdth" 88 26px/32px -0.26px' : '"Anek Latin" 650 "wdth" 88 32px/38px -0.32px')
      const card = page.getByRole('region', { name: 'Winter term exams start in 2 days' })
      const raised = await page.evaluate(() => {
        const probe = document.createElement('div')
        probe.style.boxShadow = 'var(--shadow-raised)'
        document.body.append(probe)
        const v = getComputedStyle(probe).boxShadow
        probe.remove()
        return v
      })
      expect(raised).not.toBe('none')
      expect(await card.evaluate((e) => getComputedStyle(e).boxShadow)).toMatch(new RegExp(`${raised.replace(/[()]/g, "\\$&")}$`))
    })
  })
}
