/**
 * One smoke per core route and persona (S14-06, #965).
 *
 * Each persona of the P-4 board (admin, principal, teacher, accountant) opens
 * every core route with a mocked signed-in session and the school served at
 * production scale (e2e/fixtures/scale.ts). A route the persona may not open
 * can send them elsewhere; what never happens is a crash: no uncaught page
 * error, no route or module error screen, no bounce to sign-in, and the page
 * it lands on has a visible title.
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../fixtures/test'
import type { E2ERole } from '../fixtures/test'
import { mockSchoolAtScale } from '../fixtures/scale'

/** A school day: Monday, mid-morning in Kathmandu (the budget spec's day). */
const SCHOOL_DAY = '2026-12-07'

/** The persona of each board column, as the role that maps to it (rbac-sidebar.spec.ts). */
const PERSONAS: Record<string, E2ERole> = {
  admin: 'TenantAdmin',
  principal: 'Principal',
  teacher: 'Teacher',
  accountant: 'Accountant',
}

/** The core routes (e2e/request-budgets.json, page-title.spec.ts). */
const CORE_ROUTES = [
  '/home',
  '/academics',
  '/academics/students',
  '/academics/classrooms',
  '/academics/exams',
  '/finance',
  '/finance/payments',
  '/finance/invoices',
  '/finance/accounts',
  '/finance/configuration/fee-structures',
  '/finance/payments/record',
  '/people',
  '/people/staff',
  '/people/leave',
  '/settings/school',
  '/academics/setup/year',
  '/calendar',
]

/** The shell's route error (nav.routeError.failed) and the module error screen. */
const ERROR_SCREEN = /This page didn't open|Something went wrong|We encountered an unexpected error/

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined)
}

for (const [persona, role] of Object.entries(PERSONAS)) {
  test.describe(`${persona} opens every core route @smoke`, () => {
    test.use({ role })

    for (const route of CORE_ROUTES) {
      test(`${persona}: ${route}`, async ({ page }) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await page.clock.setFixedTime(new Date(`${SCHOOL_DAY}T05:15:00Z`))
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
