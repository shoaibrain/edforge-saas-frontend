/**
 * Signed-in screenshots for parity evidence (S0-06, #805): each route at
 * 375×812, 820×1180 and 1280×800, in light and dark, with a mocked session
 * and the parity school. PNGs land in e2e/screens/out/ (a CI artifact; never
 * committed) as `<route>--<size>--<theme>.png`.
 *
 *   pnpm test:e2e:screens                                  # every route in routes.ts
 *   SCREENS_ROUTES=/finance pnpm test:e2e:screens          # just these
 */

import { fileURLToPath } from 'node:url'
import { test, expect } from '../fixtures/test'
import { SIZES, openSignedIn, type SizeName } from '../preview/harness'
import { routeSlug, screenRoutes } from './routes'

const OUT = fileURLToPath(new URL('./out/', import.meta.url))
const THEMES = ['light', 'dark'] as const

for (const theme of THEMES) {
  test.describe(`${theme} theme`, () => {
    test.use({ theme, colorScheme: theme })
    for (const route of screenRoutes()) {
      test(`${route} at every width`, async ({ page }, testInfo) => {
        for (const size of Object.keys(SIZES) as SizeName[]) {
          await openSignedIn(page, route, size)
          // Let entrance motion finish so the picture is the settled page.
          await page.waitForTimeout(600)
          const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
          expect(isDark, `the ${theme} theme did not apply`).toBe(theme === 'dark')
          const path = `${OUT}${routeSlug(route)}--${size}--${theme}.png`
          await page.screenshot({ path, fullPage: true, animations: 'disabled' })
          await testInfo.attach(`${routeSlug(route)}--${size}--${theme}`, { path, contentType: 'image/png' })
        }
      })
    }
  })
}
