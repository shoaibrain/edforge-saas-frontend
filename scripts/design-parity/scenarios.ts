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
import { PARITY_ACCOUNTS, PARITY_IDS } from '../../test-utils/fixtures/parity-school'
import { reviewWorld } from '../../test-utils/fixtures/finance-review'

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

/**
 * One student's invoices from the review world, stamped with the parity school: the account keeps
 * only its own school's open bills, and the review world names another school.
 */
const reviewInvoicesHere = reads((r) => {
  const studentId = new URL(r.request().url()).searchParams.get('studentId')
  const items = studentId ? reviewWorld().invoices.filter((i) => i.studentId === studentId) : []
  if (items.length === 0) return r.fallback()
  return r.fulfill(json({ items: items.map((i) => ({ ...i, schoolId: PARITY_IDS.schoolId })), hasMore: false }))
})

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

  // A receipt (F-6): the review world as it is; its reads failing; its receipt held. The refund sheet opens over it.
  'finance-payments-receipt:default': async () => {},
  'finance-payments-receipt:error': async (page) => {
    await page.route(api('/finance/payments/*/receipt'), fails)
    await page.route(api('/finance/payments/*'), fails)
  },
  'finance-payments-receipt:loading': async (page) => {
    await page.route(api('/finance/payments/*/receipt'), held)
  },
  'finance-payments-refund:default': async () => {},

  // A student's account (F-6): the review world as it is; its statement failing; its account read held. The credit note sheet opens over it.
  'finance-accounts-statement:default': async (page) => {
    await page.route(api('/finance/schools/*/invoices'), reviewInvoicesHere)
  },
  'finance-accounts-statement:error': async (page) => {
    await page.route(api('/finance/schools/*/invoices'), reviewInvoicesHere)
    await page.route(api('/finance/schools/*/student-accounts/*/statement'), fails)
  },
  'finance-accounts-statement:loading': async (page) => {
    await page.route(api('/finance/schools/*/student-accounts'), held)
  },
  'finance-accounts-credit-note:default': async (page) => {
    await page.route(api('/finance/schools/*/invoices'), reviewInvoicesHere)
  },
}

/** Apply the named scenario; an unknown name is a map error, never a silent default. */
export async function applyScenario(page: Page, name: string, ctx: ScenarioContext): Promise<void> {
  const scenario = SCENARIOS[name]
  if (!scenario) throw new Error(`map.json names the scenario ${name}, which scenarios.ts does not define`)
  await scenario(page, ctx)
}
