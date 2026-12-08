/**
 * Accessibility ratchet (S14-01, #960).
 *
 * Runs axe-core (WCAG 2.0/2.1 A and AA rules) on the core routes at phone
 * (375) and desktop (1280) width, light and dark (S14-04), with the same
 * mocked signed-in school as the request budget. Violations are counted per
 * rule, as nodes, and held against e2e/a11y-baseline.json:
 * { route: { phone: { rule: n }, desktop, phoneDark, desktopDark } }.
 *
 * The file only goes down: a rule over its count, or a rule not in the file,
 * fails. `E2E_A11Y_WRITE=1` rewrites it from this run (to lower it after a
 * fix). S14-02 empties it module by module.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import { test, expect } from '../fixtures/test'
import { mockSchoolAtScale } from '../fixtures/scale'

const BASELINE_FILE = fileURLToPath(new URL('../a11y-baseline.json', import.meta.url))
const AXE_SOURCE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const SCHOOL_DAY = '2026-12-07'

/** Each width in light, then in dark (S14-04: the dark sweep is the same audit). */
const SIZES = {
  phone: { width: 375, height: 812, scheme: 'light' },
  desktop: { width: 1280, height: 800, scheme: 'light' },
  phoneDark: { width: 375, height: 812, scheme: 'dark' },
  desktopDark: { width: 1280, height: 800, scheme: 'dark' },
} as const
type Size = keyof typeof SIZES
type Counts = Record<string, number>
type Baseline = Record<string, Record<Size, Counts>>

/** The core routes of the request budget (e2e/request-budgets.json). */
const A11Y_ROUTES = [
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
  '/settings/school',
  '/academics/setup/year',
  '/calendar',
]

interface AxeViolation {
  id: string
  impact: string | null
  help: string
  nodes: { target: string[] }[]
}

/** Load the route, let it settle, run axe and count the failing nodes per rule. */
async function audit(page: Page, route: string): Promise<{ counts: Counts; detail: string[] }> {
  await page.goto(route)
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined)
  await page.locator('main, [role="main"]').first().waitFor({ timeout: 15_000 }).catch(() => undefined)
  // Let entry animations finish so colour contrast reads the settled colours.
  await page.waitForTimeout(800)
  await page.addScriptTag({ content: AXE_SOURCE })
  const violations = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: unknown[] }> } }).axe
    const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] })
    return r.violations
  }) as AxeViolation[]
  const counts: Counts = {}
  const detail: string[] = []
  for (const v of violations) {
    counts[v.id] = v.nodes.length
    detail.push(`${v.id} (${v.impact}) ×${v.nodes.length}: ${v.help}\n    ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join('\n    ')}`)
  }
  return { counts, detail }
}

let baseline: Baseline = {}
try {
  baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8'))
} catch {
  baseline = {}
}
const results: Baseline = {}

test.describe('accessibility ratchet @a11y', () => {
  // Writing needs every route in one worker, so the file is written whole.
  test.describe.configure({ timeout: 120_000, ...(process.env.E2E_A11Y_WRITE ? { mode: 'serial' as const } : {}) })
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(scheme, () => {
      // The seeded app theme, as the app would remember it.
      test.use({ theme: scheme })
      const sizes = (Object.keys(SIZES) as Size[]).filter((s) => SIZES[s].scheme === scheme)
      for (const route of A11Y_ROUTES) {
        test(`${route} has no new accessibility violations (${scheme})`, async ({ page }) => {
          await page.clock.setFixedTime(new Date(`${SCHOOL_DAY}T05:15:00Z`))
          await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
          const row = (results[route] ??= {} as Record<Size, Counts>)
          const over: string[] = []
          for (const size of sizes) {
            const { width, height } = SIZES[size]
            await page.setViewportSize({ width, height })
            await page.emulateMedia({ colorScheme: scheme })
            await page.goto('about:blank')
            const { counts, detail } = await audit(page, route)
            row[size] = counts
            const allowed = baseline[route]?.[size] ?? {}
            for (const [rule, n] of Object.entries(counts)) {
              if (n > (allowed[rule] ?? 0)) over.push(`${size}: ${rule} ${n} (baseline ${allowed[rule] ?? 0})\n  ${detail.find((d) => d.startsWith(`${rule} `)) ?? ''}`)
            }
          }
          const total = (s: Size) => Object.values(row[s]).reduce((a, b) => a + b, 0)
          console.log(`a11y ${route}: ${sizes.map((s) => `${s} ${total(s)}`).join(', ')}`)
          if (!process.env.E2E_A11Y_WRITE) {
            expect(over, `New accessibility violations on ${route} (e2e/a11y-baseline.json only goes down)`).toEqual([])
          }
        })
      }
    })
  }

  test.afterAll(() => {
    const complete = A11Y_ROUTES.every((r) => (Object.keys(SIZES) as Size[]).every((s) => results[r]?.[s]))
    if (process.env.E2E_A11Y_WRITE && complete) {
      const next: Baseline = {}
      for (const r of A11Y_ROUTES) {
        const sizes = {} as Record<Size, Counts>
        for (const s of Object.keys(SIZES) as Size[]) sizes[s] = Object.fromEntries(Object.entries(results[r][s]).sort(([a], [b]) => a.localeCompare(b)))
        if (Object.values(sizes).some((c) => Object.keys(c).length > 0)) next[r] = sizes
      }
      writeFileSync(BASELINE_FILE, `${JSON.stringify(next, null, 2)}\n`)
    }
  })
})
