/**
 * One smoke per core route and persona (S14-06, #965).
 *
 * Each persona of the P-4 board (admin, principal, teacher, accountant) opens
 * every core route with a mocked signed-in session and the school served at
 * production scale (e2e/fixtures/scale.ts). A route the persona may not open
 * can send them elsewhere; what never happens is a crash: no uncaught page
 * error, no route or module error screen, no bounce to sign-in, and the page
 * it lands on has a visible title.
 *
 * Tagged @persona-smoke, not @smoke (Q7): 64 tests would double the local
 * PR gate. They run in the full suite (the `full` project, nightly on Cloud
 * Build) and on demand with `pnpm test:e2e:persona`.
 */

import { test, expect } from '../fixtures/test'
import type { E2ERole } from '../fixtures/test'
import { mockSchoolAtScale } from '../fixtures/scale'
import { CORE_ROUTES, SCHOOL_DAY, freezeSchoolDay, settle } from '../fixtures/core-routes'

/** The persona of each board column, as the role that maps to it (rbac-sidebar.spec.ts). */
const PERSONAS: Record<string, E2ERole> = {
  admin: 'TenantAdmin',
  principal: 'Principal',
  teacher: 'Teacher',
  accountant: 'Accountant',
}

/** The shell's route error (nav.routeError.failed) and the module error screen. */
const ERROR_SCREEN = /This page didn't open|Something went wrong|We encountered an unexpected error/

for (const [persona, role] of Object.entries(PERSONAS)) {
  test.describe(`${persona} opens every core route @persona-smoke`, () => {
    test.use({ role })

    for (const route of CORE_ROUTES) {
      test(`${persona}: ${route}`, async ({ page }) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await freezeSchoolDay(page)
        await mockSchoolAtScale(page, role, { today: SCHOOL_DAY })
        await page.setViewportSize({ width: 1280, height: 800 })

        await page.goto(route)
        await settle(page)

        await expect(page).not.toHaveURL(/\/(login|signin|auth)\b/)
        await expect(page.locator('h1:visible').first()).toBeVisible({ timeout: 15_000 })
        await expect(page.getByText(ERROR_SCREEN)).toHaveCount(0)
        expect(errors, `Uncaught errors on ${route} as ${persona}`).toEqual([])
      })
    }
  })
}
