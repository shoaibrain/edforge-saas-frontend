/**
 * Signed-in visual baselines for the core routes (S14-05, #964).
 *
 * The S0-06 screens (e2e/screens/routes.ts), turned into baselines: each core
 * route at phone 375 and desktop 1280, in light and dark, with a mocked
 * session, the parity school at production scale and a fixed school day, so
 * the picture only changes when the UI does. Opt-in like the rest of the
 * visual harness; the `visual` label on a PR runs it against the production
 * build on Linux (.github/workflows/visual-regression.yml).
 *
 *   VISUAL_REGRESSION=1 pnpm playwright test e2e/tests/core-routes-visual.spec.ts --project=chromium
 *   ... --update-snapshots    # after an intended UI change, on Linux
 */

import { test, expect } from '../fixtures/test'
import { mockSchoolAtScale } from '../fixtures/scale'
import { SCREEN_ROUTES, routeSlug } from '../screens/routes'

/** A school day: Monday, mid-morning in Kathmandu (the budget spec's day). */
const SCHOOL_DAY = '2026-12-07'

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
            await page.clock.setFixedTime(new Date(`${SCHOOL_DAY}T05:15:00Z`))
            await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
            await page.setViewportSize(viewport)
            await page.goto(route)
            await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined)
            await expect(page).not.toHaveURL(/\/login/)
            await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 })
            // No skeleton left: a slower runner can still be loading at network idle.
            await expect(page.locator('.animate-pulse:visible')).toHaveCount(0, { timeout: 20_000 })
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
