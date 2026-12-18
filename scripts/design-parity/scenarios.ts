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

  // The counter's states: the review's four bills for one student (oldest first, one part-paid),
  // a sister's bill under "Also in this family", and the guardian on the family. The large school
  // is the big state's size, so it needs nothing over the mocks.
  'finance-counter-take-payment:student': async (page, { today }) => {
    await counterStudent(page, today)
    await counterDay(page, today, REVIEW_DAY)
  },
  'finance-counter-take-payment:paid': async (page, { today }) => {
    await counterStudent(page, today)
    await counterDay(page, today, REVIEW_DAY)
    await page.route(api('/finance/schools/*/payments/manual'), (r) =>
      r.request().method() === 'POST'
        ? r.fulfill(json({ id: 'pay-counter-1189', schoolId: PARITY_IDS.schoolId, studentId: COUNTER_STUDENT, invoiceId: null, amount: (r.request().postDataJSON() as { amount: number }).amount, currency: 'NPR', gateway: 'cash', status: 'completed', receiptNumber: 'R-1189', createdAt: `${today}T03:56:00.000Z`, paidAt: `${today}T03:56:00.000Z` }, 201))
        : r.fallback(),
    )
  },
  // A refusal by its code: these bills owe less than the money now (another payment landed).
  'finance-counter-take-payment:error': async (page, { today }) => {
    await counterStudent(page, today)
    await counterDay(page, today, REVIEW_DAY)
    await page.route(api('/finance/schools/*/payments/manual'), (r) =>
      r.request().method() === 'POST' ? r.fulfill(json({ statusCode: 422, code: 'PAYMENT_EXCEEDS_ALLOCATABLE', message: 'Payment exceeds allocatable amount' }, 422)) : r.fallback(),
    )
  },
  // The big school's busy day: the accountant's 61 receipts (cash, eSewa, QR, bank) and three
  // families who said they would come in today.
  'finance-counter-take-payment:big': async (page, { today }) => {
    await counterDay(page, today, [['cash', 55, 4400], ['esewa', 2, 62400], ['fonepay', 2, 45200], ['bank_transfer', 2, 25600]])
    const owing = PARITY_ACCOUNTS.filter((a, i, all) => a.balance > 7200 && all.findIndex((b) => b.studentName === a.studentName) === i).slice(0, 3)
    const promised = [...owing.map((a, i) => ({ ...a, promise: { id: `promise-${i + 1}`, amount: [3950, 4100, 2600][i], promisedDate: today, state: 'pending' } })), ...PARITY_ACCOUNTS.filter((a) => !owing.includes(a))]
    await page.route(api('/finance/schools/*/student-accounts'), reads((r) => r.fulfill(json({ items: promised, hasMore: false }))))
  },
}

/** A parity student who owes; the counter scenarios give them the review's bills. */
const COUNTER_STUDENT = 'stu-230'
const COUNTER_SISTER = 'stu-231'

const dayFrom = (today: string, days: number) => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

async function counterStudent(page: Page, today: string): Promise<void> {
  const bill = (n: string, fee: string, owed: number, paid: number, days: number) => ({
    id: `inv-counter-${n}`,
    invoiceNumber: `INV-2083-${n}`,
    schoolId: PARITY_IDS.schoolId,
    studentId: COUNTER_STUDENT,
    studentName: 'Aarav Sharma',
    status: paid > 0 ? 'partially_paid' : days < 0 ? 'overdue' : 'issued',
    currency: 'NPR',
    academicYear: '2083',
    issuedDate: dayFrom(today, Math.min(days, 0) - 15),
    dueDate: dayFrom(today, days),
    grandTotal: owed + paid,
    amountPaid: paid,
    amountDue: owed,
    lineItems: [{ id: `line-${n}`, feeStructureId: `fee-${n}`, description: fee, quantity: 1, unitPrice: owed + paid, total: owed + paid }],
  })
  const bills = [bill('0412', 'Mangsir tuition, balance', 1400, 2100, -27), bill('0533', 'Poush tuition', 3500, 0, -12), bill('0534', 'Poush transport, Route 3', 800, 0, -12), bill('0561', 'Term 2 exam fee', 600, 0, 27)]
  const family = { id: 'fam-counter', schoolId: PARITY_IDS.schoolId, name: 'Sharma family', primaryContact: { name: 'Sarita Sharma', relationship: 'mother', hasPhone: true } }
  await page.route(api('/finance/schools/*/invoices'), reads((r) =>
    new URL(r.request().url()).searchParams.get('studentId') === COUNTER_STUDENT ? r.fulfill(json({ items: bills, hasMore: false })) : r.fallback(),
  ))
  await page.route(api(`/academics/students/${COUNTER_STUDENT}/family`), reads((r) =>
    r.fulfill(json({ family, siblings: [{ studentId: COUNTER_SISTER, studentName: 'Aditi Sharma', gradeLevel: '2', status: 'active' }] })),
  ))
  await page.route(api('/finance/schools/*/families/fam-counter/open-invoices'), reads((r) =>
    r.fulfill(json({
      familyId: 'fam-counter',
      students: [{ studentId: COUNTER_STUDENT, studentName: 'Aarav Sharma' }, { studentId: COUNTER_SISTER, studentName: 'Aditi Sharma' }],
      openInvoices: [
        ...bills.map((b) => ({ invoiceId: b.id, invoiceNumber: b.invoiceNumber, studentId: COUNTER_STUDENT, studentName: 'Aarav Sharma', gradeLevel: '6', amountDue: b.amountDue, dueDate: b.dueDate, status: b.status, currency: 'NPR' })),
        { invoiceId: 'inv-counter-0540', invoiceNumber: 'INV-2083-0540', studentId: COUNTER_SISTER, studentName: 'Aditi Sharma', gradeLevel: '2', amountDue: 2200, dueDate: dayFrom(today, 9), status: 'issued', currency: 'NPR' },
      ],
      totalDue: 8500,
    })),
  ))
  // No payment from this family in the last ten minutes.
  await page.route(api('/finance/schools/*/payments'), reads((r) => {
    const q = new URL(r.request().url()).searchParams
    return q.get('familyId') || q.get('studentId') ? r.fulfill(json({ items: [], hasMore: false })) : r.fallback()
  }))
}

/** The accountant's day at the counter so far: `ways` is [gateway, receipts, each amount], newest first. */
async function counterDay(page: Page, today: string, ways: ReadonlyArray<[string, number, number]>): Promise<void> {
  let n = 0
  const taken = ways
    .flatMap(([gateway, count, each]) =>
      Array.from({ length: count }, () => {
        n += 1
        const at = new Date(Date.parse(`${today}T03:25:00.000Z`) + n * 120_000).toISOString()
        const a = PARITY_ACCOUNTS[(n * 7) % PARITY_ACCOUNTS.length]!
        return { id: `pay-day-${n}`, schoolId: PARITY_IDS.schoolId, studentId: a.studentId, studentName: a.studentName, amount: each, currency: 'NPR', gateway, status: 'completed', paidBy: 'e2e-accountant', receiptNumber: `R-${1100 + n}`, createdAt: at, paidAt: at }
      }),
    )
    .reverse()
  // The drawer's read names no payer; a payer's own read falls through to the scenario's.
  await page.route(api('/finance/schools/*/payments'), reads((r) => {
    const q = new URL(r.request().url()).searchParams
    return q.get('familyId') || q.get('studentId') || q.get('search') ? r.fallback() : r.fulfill(json({ items: taken, hasMore: false }))
  }))
}

/** The review's drawer: 14 receipts, NPR 1,27,800. */
const REVIEW_DAY: ReadonlyArray<[string, number, number]> = [['cash', 9, 6800], ['esewa', 2, 15600], ['fonepay', 2, 11300], ['bank_transfer', 1, 12800]]

/** Apply the named scenario; an unknown name is a map error, never a silent default. */
export async function applyScenario(page: Page, name: string, ctx: ScenarioContext): Promise<void> {
  const scenario = SCENARIOS[name]
  if (!scenario) throw new Error(`map.json names the scenario ${name}, which scenarios.ts does not define`)
  await scenario(page, ctx)
}
