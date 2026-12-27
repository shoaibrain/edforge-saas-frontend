/**
 * The core routes and how a spec waits for one to settle (R3/R5 of the Phase 3
 * review). One list for the request budget, the a11y ratchet, the persona
 * smokes, the page-title check, the S0-06 screens and the visual baselines.
 * They had drifted to 14, 16 and 17 routes.
 */

import type { Page } from '@playwright/test'
import { expect } from './test'
import { fixDate } from './fix-date'

/** A school day under any school week: Monday, mid-morning in Kathmandu. */
export const SCHOOL_DAY = '2026-12-07'

/** Freeze the page's clock on SCHOOL_DAY. Call before page.goto. */
export async function freezeSchoolDay(page: Page): Promise<void> {
  await fixDate(page, `${SCHOOL_DAY}T05:15:00Z`)
}

/**
 * The routes of e2e/request-budgets.json: the core routes, then the heavy
 * screens the plan names (Fee structures, Bill students, Calendar, Take a
 * payment). Classrooms › Attendance is a legacy link that lands on /academics
 * since S10-01, so /academics carries its budget. The Gradebook tab reads
 * every classroom from the sections summary (#867), so it has a budget of its own.
 */
export const BUDGET_ROUTES = [
  '/home',
  '/academics',
  '/academics/students',
  '/academics/classrooms',
  '/academics/classrooms?tab=gradebook',
  '/academics/exams',
  '/finance',
  '/finance/payments',
  '/finance/accounts?view=bills',
  '/finance/accounts',
  '/finance/configuration/fee-structures',
  '/finance/invoices/generate?mode=batch',
  '/finance/counter',
  '/people',
  '/people/staff',
  '/settings/school',
  '/academics/setup/year',
  '/calendar',
] as const

/** The core routes: each budgeted page once, without its tab or mode variants. */
export const CORE_ROUTES: readonly string[] = BUDGET_ROUTES.filter((r) => !r.includes('?'))

/**
 * Wait until a route has settled: the network is quiet, the page has a main
 * landmark, no skeleton is showing, and its text has held still for a second
 * (some pages load in stages with no skeleton). A slow runner waits longer;
 * it never captures or audits a half-built page.
 */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined)
  await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.animate-pulse:visible')).toHaveCount(0, { timeout: 20_000 })
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __settleText?: string; __settleSame?: number }
      const text = document.querySelector('main')?.textContent ?? ''
      if (w.__settleText === text) return (w.__settleSame = (w.__settleSame ?? 0) + 1) >= 5
      w.__settleText = text
      w.__settleSame = 0
      return false
    },
    undefined,
    { polling: 200, timeout: 20_000 },
  )
}
