/**
 * Per-entry API scenarios: how a map entry asks for a state the parity school
 * does not show by itself (an empty list, a read that fails, a read that never
 * answers). An entry names one in `scenario`; openReact applies it after the
 * parity school's mocks and before navigating, so its routes answer first
 * (Playwright tries the most recently registered route first). Names are
 * `<screen id>:<state>`, the MSW scenario names the coverage table expects; a
 * screen lists its own under `scenarios` beside `captures`.
 *
 * Self-contained on purpose (no e2e fixture imports), so it runs under vitest.
 */

import type { Page, Route } from '@playwright/test'
import { PARITY_ACCOUNTS } from '../../test-utils/fixtures/parity-school'

export interface ScenarioContext {
  /** The school day the capture's clock is frozen on, YYYY-MM-DD. */
  today: string
}

export type Scenario = (page: Page, ctx: ScenarioContext) => Promise<void>

/** `/academics/students/*` → a matcher on the request's /api path (`*` is one segment). */
export function api(pattern: string): (url: URL) => boolean {
  const re = new RegExp(`^/api${pattern.replace(/\*/g, '[^/]+')}$`)
  return (url) => re.test(url.pathname)
}

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const reads = (handler: (route: Route) => unknown) => (route: Route) =>
  route.request().method() === 'GET' ? handler(route) : route.fallback()

/** The read answers 500, as a server that is down does. */
const fails = reads((r) => r.fulfill(json({ statusCode: 500, message: 'Internal server error' }, 500)))
/** The read answers an empty page. */
const none = reads((r) => r.fulfill(json({ items: [], hasMore: false })))
/** The course list always carries its count (courses.controller counts the GSI). */
const noCourses = reads((r) => r.fulfill(json({ items: [], hasMore: false, total: 0 })))
/** The read never answers: the page stays on its loading state. */
const held = reads(() => undefined)

export const SCENARIOS: Record<string, Scenario> = {
  'academics-students-record:error': async (page) => {
    await page.route(api('/academics/students/*/profile'), fails)
  },

  'academics-exams-exam:loading': async (page) => {
    await page.route(api('/academics/exams/exam-scale-7'), held)
  },

  'academics-classes-list:empty': async (page) => {
    await page.route(api('/academics/sections'), none)
  },
  'academics-classes-list:error': async (page) => {
    await page.route(api('/academics/sections'), fails)
  },
  'academics-classes-list:loading': async (page) => {
    await page.route(api('/academics/sections'), held)
  },

  // The parity school serves no course usage (the curriculum's own read); with no courses there is none to count.
  'academics-curriculum-courses:empty': async (page) => {
    await page.route(api('/academics/courses/usage'), none)
    await page.route(api('/academics/courses'), noCourses)
  },
  'academics-curriculum-courses:error': async (page) => {
    await page.route(api('/academics/courses/usage'), none)
    await page.route(api('/academics/courses'), fails)
  },
  'academics-curriculum-courses:loading': async (page) => {
    await page.route(api('/academics/courses/usage'), none)
    await page.route(api('/academics/courses'), held)
  },

  // Before the first payment: no payments, and three families who said they would come in today
  // (the review's three: part of what they owe, the whole of it, part again).
  'finance-payments-payments:empty': async (page, { today }) => {
    await page.route(api('/finance/schools/*/payments'), none)
    const owing = PARITY_ACCOUNTS.filter((a, i, all) => a.balance > 7200 && all.findIndex((b) => b.studentName === a.studentName) === i).slice(0, 3)
    const promised = owing.map((a, i) => ({
      ...a,
      promise: { id: `promise-${i + 1}`, amount: [2000, a.balance, 3950][i], promisedDate: today, state: 'pending' },
    }))
    await page.route(api('/finance/schools/*/student-accounts'), reads((r) => r.fulfill(json({ items: promised, hasMore: false }))))
  },

  // Cheques waiting to clear (#1505): four cheques at the bank, the oldest past the usual 2 days,
  // and one cleared yesterday. Only the cheque list is answered; every other read is the parity school's.
  'pending-cheques-cheques:default': async (page, { today }) => {
    const day = (n: number) => new Date(Date.parse(`${today}T05:00:00Z`) - n * 86_400_000).toISOString()
    const kids = PARITY_ACCOUNTS.filter((a, i, all) => all.findIndex((b) => b.studentName === a.studentName) === i).slice(0, 5)
    const cheque = (i: number, ago: number, amount: number, ref: string, clearance: 'pending' | 'cleared') => ({
      id: `chq-${i}`, schoolId: kids[i].schoolId, studentId: kids[i].studentId, studentName: kids[i].studentName, gradeLevel: kids[i].gradeLevel,
      amount, currency: 'NPR', gateway: 'cheque', status: 'completed', paidAt: day(ago), createdAt: day(ago),
      receiptNumber: `R-${1170 + i}`, invoiceNumber: `INV-2083-${String(530 + i).padStart(4, '0')}`, gatewayTransactionId: ref,
      payerName: `Guardian of ${kids[i].studentName.split(' ')[0]}`, clearance,
      ...(clearance === 'cleared' ? { clearanceAt: day(1) } : {}),
    })
    const items = [
      cheque(0, 4, 14400, 'Nabil Bank 118204', 'pending'),
      cheque(1, 2, 9100, 'NIC Asia Bank 004417', 'pending'),
      cheque(2, 1, 18000, 'Nabil Bank 330951', 'pending'),
      cheque(3, 0, 6250, 'Global IME Bank 772310', 'pending'),
      cheque(4, 3, 4100, 'Himalayan Bank 551092', 'cleared'),
    ]
    await page.route(api('/finance/schools/*/payments'), (route) => {
      const url = new URL(route.request().url())
      if (route.request().method() !== 'GET' || url.searchParams.get('gateway') !== 'cheque') return route.fallback()
      return route.fulfill(json({ items, hasMore: false }))
    })
  },
}

/** Apply the named scenario; an unknown name is a map error, never a silent default. */
export async function applyScenario(page: Page, name: string, ctx: ScenarioContext): Promise<void> {
  const scenario = SCENARIOS[name]
  if (!scenario) throw new Error(`map.json names the scenario ${name}, which scenarios.ts does not define`)
  await scenario(page, ctx)
}
