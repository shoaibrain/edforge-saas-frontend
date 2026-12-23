/**
 * Record kit golden page (/dev/golden/record): the same steps the approved
 * student record (design 2.0.1, academics/students/record) runs, on the kit.
 * GOLDEN_CAPTURE=<dir> also writes the page per device and theme for the
 * side-by-side check.
 */
import { expect, test } from '../../fixtures/test'

const DEVICES = {
  desktop: { width: 1440, height: 900, touch: false },
  ipad: { width: 1180, height: 820, touch: true },
  phone: { width: 390, height: 844, touch: true },
} as const

test.describe('record golden', () => {
  test.use({ role: 'TenantAdmin' })

  test('rows that open something are links with a chevron; Needs attention leads', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/dev/golden/record')
    await expect(page.getByRole('heading', { level: 1, name: 'Ethan Carter' })).toBeVisible()
    const headings = await page.getByRole('heading', { level: 2 }).allTextContents()
    expect(headings).toEqual(['Needs attention', 'This term', 'Coming up', 'Family and health', 'Record'])
    const late = page.getByRole('link', { name: /January tuition is 11 days late/ })
    await expect(late).toHaveAttribute('href', '#fees')
    const grid = await page.getByRole('region', { name: 'This term' }).boundingBox()
    const right = await page.getByRole('region', { name: 'Family and health' }).boundingBox()
    expect(right!.x).toBeGreaterThan(grid!.x + grid!.width)
  })

  test('More opens its menu; Escape closes it and returns focus', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/dev/golden/record')
    const more = page.getByRole('button', { name: 'More' })
    await more.click()
    const menu = page.getByRole('menu', { name: 'More' })
    await expect(menu.getByRole('menuitem')).toHaveText(['Edit', 'Print report card', 'Print ID card', 'Ethan is leaving the school'])
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(more).toBeFocused()
  })

  test('on a phone the head is centred, one column, and the jobs leave the head', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/dev/golden/record')
    const name = await page.getByRole('heading', { level: 1, name: 'Ethan Carter' }).boundingBox()
    expect(Math.abs(name!.x + name!.width / 2 - 195)).toBeLessThan(24)
    await expect(page.getByRole('button', { name: 'Take $4,500' })).toBeHidden()
    const a = await page.getByRole('region', { name: 'This term' }).boundingBox()
    const b = await page.getByRole('region', { name: 'Family and health' }).boundingBox()
    expect(b!.y).toBeGreaterThan(a!.y)
  })

  test('loading keeps the name and says what is opening', async ({ page }) => {
    await page.goto('/dev/golden/record?state=loading')
    await expect(page.getByRole('status').filter({ hasText: "Opening Ethan's record…" })).toBeVisible()
  })

})

const dir = process.env.GOLDEN_CAPTURE
test.describe('record golden captures', () => {
  test.skip(!dir, 'Set GOLDEN_CAPTURE=<dir> to write the captures.')
  test.use({ role: 'TenantAdmin' })
  for (const theme of ['light', 'dark'] as const) {
    for (const [device, v] of Object.entries(DEVICES)) {
      test.describe(`${device} ${theme}`, () => {
        test.use({ theme, colorScheme: theme, viewport: { width: v.width, height: v.height }, hasTouch: v.touch, isMobile: device === 'phone' })
        for (const state of ['', 'loading', 'error', 'empty']) {
          test(state || 'record', async ({ page }) => {
            await page.goto(`/dev/golden/record${state ? `?state=${state}` : ''}`)
            await expect(page).not.toHaveURL(/\/login/)
            await expect(page.getByText(/Ethan Carter|record couldn't open|isn't here any more/).first()).toBeVisible()
            await page.waitForTimeout(500)
            await page.screenshot({ path: `${dir}/record-${state || 'record'}-${device}-${theme}.png`, animations: 'disabled' })
          })
        }
      })
    }
  }
})
