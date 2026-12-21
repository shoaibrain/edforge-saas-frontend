/**
 * Signed-in visual baselines for the core routes (S14-05, #964).
 *
 * The S0-06 screens (e2e/screens/routes.ts), turned into baselines: each core
 * route at phone 375 and desktop 1280, in light and dark, with a mocked
 * session, the parity school at production scale and a fixed school day, so
 * the picture only changes when the UI does. Opt-in like the rest of the
 * visual harness. It has no committed baselines and runs in no gate; landing-page
 * parity (scripts/ci/landing-parity.mjs) is the production-build render check.
 *
 *   VISUAL_REGRESSION=1 pnpm playwright test e2e/tests/core-routes-visual.spec.ts --project=chromium
 *   Baselines are the GitHub runner's renders (fonts rasterise ~2 % apart from
 *   other Linux hosts): refresh them from the run's *-actual.png artifact.
 */

import { test, expect } from '../fixtures/test'
import { mockSchoolAtScale } from '../fixtures/scale'
import { SCREEN_ROUTES, routeSlug } from '../screens/routes'
import { SCHOOL_DAY, freezeSchoolDay, settle } from '../fixtures/core-routes'


const SIZES = {
  phone: { width: 375, height: 812 },
  desktop: { width: 1280, height: 800 },
} as const

test.describe('core routes visual baselines', () => {
  test.skip(process.env.VISUAL_REGRESSION !== '1', 'Set VISUAL_REGRESSION=1 to compare against the baselines.')

  for (const theme of ['light', 'dark'] as const) {
    test.describe(theme, () => {
      test.use({ theme, colorScheme: theme })

      for (const route of SCREEN_ROUTES) {
        for (const [size, viewport] of Object.entries(SIZES)) {
          test(`${route} at ${size} (${theme})`, async ({ page }) => {
            await freezeSchoolDay(page)
            await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
            await page.setViewportSize(viewport)
            await page.goto(route)
            await expect(page).not.toHaveURL(/\/login/)
            await settle(page)
            // Let entrance motion and late images settle.
            await page.waitForTimeout(800)
            await expect(page).toHaveScreenshot(`${routeSlug(route)}--${size}--${theme}.png`, {
              animations: 'disabled',
              caret: 'hide',
            })
          })
        }
      }
    })
  }
})
