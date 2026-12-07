/**
 * Per-route request budget (S0-02, #801).
 *
 * Visits each budget route at phone, tablet and desktop size with a mocked
 * signed-in session, waits for the network to go quiet, and counts the API
 * requests the page made. The mock serves the core lists at production scale
 * (e2e/fixtures/scale.ts), so a drain costs what it costs in production.
 *
 * Budgets live in e2e/request-budgets.json as { route: { phone, tablet,
 * desktop } }. The file only goes down: a count over its budget fails, and
 * every run prints the table. `E2E_BUDGET_WRITE=1` rewrites the file with
 * the counts of this run (to lower it after a cut); `E2E_BUDGET_WRITE=max`
 * keeps the larger of the stored and measured count, so seeding over a few
 * runs absorbs the one or two reads whose timing varies (a dock badge that
 * lands inside or outside the quiet window).
 *
 * The clock is pinned to a school day (a Monday), on the page and in the
 * mock alike, so a weekend run never measures a day with no registers.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import { test, expect } from '../fixtures/test'
import { mockSchoolAtScale } from '../fixtures/scale'

const BUDGET_FILE = fileURLToPath(new URL('../request-budgets.json', import.meta.url))
/** A school day under any school week: Monday, mid-morning in Kathmandu. */
const SCHOOL_DAY = '2026-12-07'

export const VIEWPORTS = {
  phone: { width: 375, height: 812 },
  tablet: { width: 820, height: 1180 },
  desktop: { width: 1280, height: 800 },
} as const
type Size = keyof typeof VIEWPORTS
type Budgets = Record<string, Record<Size, number>>

/**
 * The core routes, then the heavy screens the plan names (Fee structures, Bill students, Calendar, Take a payment).
 * Classrooms › Attendance is a legacy link that lands on /academics since S10-01, so /academics carries its budget.
 * The Gradebook tab reads every classroom from the sections summary (#867), so it has a budget of its own.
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
  '/finance/invoices',
  '/finance/accounts',
  '/finance/configuration/fee-structures',
  '/finance/invoices/generate?mode=batch',
  '/finance/payments/record',
  '/people',
  '/people/staff',
  '/settings/school',
  '/academics/setup/year',
  '/calendar',
]

const QUIET_MS = 2_500
const CAP_MS = 20_000

/** Telemetry and static paths are not API work the page waits on. */
function isCountedApi(url: string): boolean {
  const { pathname } = new URL(url)
  if (!pathname.startsWith('/api/')) return false
  return !/\/(telemetry|vitals|metrics|analytics\/events|logs)(\/|$)/.test(pathname)
}

/** Count API requests from navigation until the network has been quiet for 2.5 s (20 s cap). */
async function countRequests(page: Page, route: string): Promise<{ count: number; paths: string[] }> {
  const paths: string[] = []
  let inFlight = 0
  let last = Date.now()
  page.on('request', (req) => {
    last = Date.now()
    if (!isCountedApi(req.url())) return
    inFlight++
    const u = new URL(req.url())
    paths.push(`${req.method()} ${u.pathname}${u.search}`)
  })
  const settle = (req: { url(): string }) => {
    last = Date.now()
    if (isCountedApi(req.url())) inFlight = Math.max(0, inFlight - 1)
  }
  page.on('requestfinished', settle)
  page.on('requestfailed', settle)

  const started = Date.now()
  await page.goto(route)
  while (Date.now() - started < CAP_MS) {
    if (inFlight === 0 && Date.now() - last >= QUIET_MS) break
    await page.waitForTimeout(250)
  }
  return { count: paths.length, paths }
}

const budgets: Budgets = JSON.parse(readFileSync(BUDGET_FILE, 'utf8'))
const results: Budgets = {}

test.describe('request budget @smoke', () => {
  for (const route of BUDGET_ROUTES) {
    test(`${route} stays within its request budget`, async ({ page, captured }) => {
      await page.clock.setFixedTime(new Date(`${SCHOOL_DAY}T05:15:00Z`))
      await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
      const row = {} as Record<Size, number>
      const over: string[] = []
      for (const size of Object.keys(VIEWPORTS) as Size[]) {
        await page.setViewportSize(VIEWPORTS[size])
        await page.goto('about:blank')
        const { count, paths } = await countRequests(page, route)
        row[size] = count
        const budget = budgets[route]?.[size]
        if (budget === undefined || count > budget) {
          over.push(`${size}: ${count} requests, budget ${budget ?? 'none'}\n  ${paths.join('\n  ')}`)
        }
      }
      results[route] = row
      console.log(`budget ${route}: phone ${row.phone}, tablet ${row.tablet}, desktop ${row.desktop}`)
      // Honest mocks: every request on a budget route is served by a real handler.
      expect([...new Set(captured.unmocked)], 'API calls only the catch-all answered (add them to e2e/fixtures/scale.ts)').toEqual([])
      if (!process.env.E2E_BUDGET_WRITE) {
        expect(over, `Over budget on ${route} (e2e/request-budgets.json only goes down)`).toEqual([])
      }
    })
  }

  test.afterAll(() => {
    const pad = (s: string | number, n: number) => String(s).padStart(n)
    const lines = Object.entries(results).map(([route, r]) => {
      const b = budgets[route] ?? ({} as Record<Size, number>)
      const cell = (s: Size) => `${pad(r[s], 3)}/${pad(b[s] ?? '-', 3)}`
      return `${route.padEnd(42)} ${cell('phone')}  ${cell('tablet')}  ${cell('desktop')}`
    })
    console.log(`\nRequest budget (count/budget)\n${'route'.padEnd(42)}   phone   tablet  desktop\n${lines.join('\n')}\n`)
    if (process.env.E2E_BUDGET_WRITE && Object.keys(results).length === BUDGET_ROUTES.length) {
      const keepMax = process.env.E2E_BUDGET_WRITE === 'max'
      const next = Object.fromEntries(
        BUDGET_ROUTES.map((r) => [
          r,
          keepMax ? (Object.fromEntries(Object.keys(VIEWPORTS).map((s) => [s, Math.max(results[r][s as Size], budgets[r]?.[s as Size] ?? 0)])) as Record<Size, number>) : results[r],
        ]),
      )
      writeFileSync(BUDGET_FILE, `${JSON.stringify(next, null, 2)}\n`)
    }
  })
})
