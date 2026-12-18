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


/**
 * The staff directory's presence read (GET /users/summary?view=presence) for the parity school's
 * 24 staff, mirroring the review's SEEN table: who is on now, minutes ago, this morning, yesterday,
 * not for days, and the three with no login (no row). The capture's clock is 05:15Z on the school day.
 */
const PRESENCE_AGO_MIN: Record<number, number> = {
  1: 1, 2: 2, 3: 1, 4: 11 * 24 * 60, 5: 12, 6: 34, 7: 16 * 60, 8: 2, 9: 170, 10: 1, 11: 70, 12: 2, 13: 4, 15: 13 * 60, 17: 1, 18: 280, 19: 21, 20: 5 * 24 * 60,
}
const presenceRead = (today: string) => {
  const now = Date.parse(`${today}T05:15:00Z`)
  const items = Object.entries(PRESENCE_AGO_MIN).map(([n, min]) => ({
    userId: `user-staff-${String(n).padStart(3, '0')}`,
    lastSeenAt: new Date(now - min * 60_000).toISOString(),
    band: min < 24 * 60 ? 'today' : min < 7 * 24 * 60 ? 'week' : 'older',
  }))
  return json({ items })
}
const staffPresence: Scenario = async (page, { today }) => {
  await page.route((url) => url.pathname === '/api/users/summary' && url.searchParams.get('view') === 'presence', reads((r) => r.fulfill(presenceRead(today))))
}

export const SCENARIOS: Record<string, Scenario> = {
  'people-staff-staff-directory:default': staffPresence,
  'people-staff-staff-directory:filtered': staffPresence,
  'people-staff-staff-directory:empty': async (page, ctx) => {
    await staffPresence(page, ctx)
    await page.route(api('/staff'), none)
  },
  'people-staff-staff-directory:error': async (page, ctx) => {
    await staffPresence(page, ctx)
    await page.route(api('/staff'), fails)
  },
  'people-staff-staff-directory:loading': async (page, ctx) => {
    await staffPresence(page, ctx)
    await page.route(api('/staff'), held)
  },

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
}

/** Apply the named scenario; an unknown name is a map error, never a silent default. */
export async function applyScenario(page: Page, name: string, ctx: ScenarioContext): Promise<void> {
  const scenario = SCENARIOS[name]
  if (!scenario) throw new Error(`map.json names the scenario ${name}, which scenarios.ts does not define`)
  await scenario(page, ctx)
}
