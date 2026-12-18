/**
 * The finance records the review screens open by id (invoice, receipt, statement,
 * credit note), answered from the review world. Each handler serves only an id
 * the review world holds and falls back otherwise, so the parity school's lists
 * keep their own answers. Without these the shell catch-all answered `200 {}`
 * for GET /finance/payments/:id, a body with no `status`, which the receipt
 * route read as a payment in an unknown state.
 */
import type { Page, Route } from '@playwright/test'
import { familySummary, ledgerOf, receiptOf, reviewWorld, statementOf } from '../../test-utils/fixtures/finance-review'

function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

function api(pattern: string): (url: URL) => boolean {
  const re = new RegExp(`^/api${pattern.replace(/\*/g, '[^/]+')}$`)
  return (url) => re.test(url.pathname)
}

const segment = (route: Route, fromEnd: number) => new URL(route.request().url()).pathname.split('/').at(-1 - fromEnd) ?? ''
const query = (route: Route) => new URL(route.request().url()).searchParams
const list = <T>(items: readonly T[]) => ({ items, hasMore: false })

function served(route: Route, body: unknown) {
  if (route.request().method() !== 'GET' || body === undefined) return route.fallback()
  return route.fulfill(json(body))
}

export async function mockFinanceRecords(page: Page): Promise<void> {
  const w = reviewWorld()
  const payment = (id: string) => w.payments.find((p) => p.id === id)
  const account = (id: string) => w.accounts.find((a) => a.id === id || a.studentId === id)
  const student = (id: string) => w.students.find((s) => s.studentId === id)

  await page.route(api('/finance/payments/*'), (r) => served(r, payment(segment(r, 0))))
  await page.route(api('/finance/payments/*/receipt'), (r) => {
    const p = payment(segment(r, 1))
    return served(r, p && receiptOf(w, p))
  })
  await page.route(api('/finance/schools/*/invoices/*'), (r) => served(r, w.invoices.find((i) => i.id === segment(r, 0))))
  await page.route(api('/finance/schools/*/invoices/*/payments'), (r) => {
    const id = segment(r, 1)
    if (!w.invoices.some((i) => i.id === id)) return r.fallback()
    return served(r, w.payments.filter((p) => p.invoiceId === id || (p.applications ?? []).some((a) => a.targetType === 'invoice' && a.invoiceId === id)))
  })
  await page.route(api('/finance/schools/*/invoices/*/provenance'), (r) =>
    w.invoices.some((i) => i.id === segment(r, 1)) ? served(r, { source: 'standard', agreementId: null }) : r.fallback(),
  )
  await page.route(api('/finance/schools/*/invoices'), (r) => {
    const id = query(r).get('studentId')
    return served(r, id && student(id) ? list(w.invoices.filter((i) => i.studentId === id)) : undefined)
  })
  await page.route(api('/finance/schools/*/student-accounts'), (r) => {
    const id = query(r).get('studentId')
    const a = id ? account(id) : undefined
    return served(r, a && list([a]))
  })
  await page.route(api('/finance/schools/*/families/*/summary'), (r) => {
    const id = segment(r, 1)
    return served(r, w.families.some((f) => f.id === id) ? familySummary(w, id) : undefined)
  })
  await page.route(api('/finance/schools/*/student-accounts/*'), (r) => served(r, account(segment(r, 0))))
  await page.route(api('/finance/schools/*/student-accounts/*/ledger'), (r) => {
    const a = account(segment(r, 1))
    return served(r, a && list(ledgerOf(w, a.id)))
  })
  await page.route(api('/finance/schools/*/student-accounts/*/statement'), (r) => {
    const a = account(segment(r, 1))
    return served(r, a && statementOf(w, a.id))
  })
  for (const [path, rows] of [
    ['credit-notes', w.creditNotes],
    ['collection-notes', w.notes],
    ['instalment-plans', w.plans],
  ] as const) {
    await page.route(api(`/finance/schools/*/${path}`), (r) => {
      const id = query(r).get('studentId')
      return served(r, id && student(id) ? list((rows as readonly { studentId?: string }[]).filter((x) => x.studentId === id)) : undefined)
    })
  }
  await page.route(api('/finance/schools/*/refunds'), (r) => {
    const id = query(r).get('paymentId')
    return served(r, id && payment(id) ? list(w.refunds.filter((x) => x.paymentId === id)) : undefined)
  })
  await page.route(api('/academics/students/*/family'), (r) => {
    const s = student(segment(r, 1))
    const fam = s && w.families.find((f) => f.id === s.familyId)
    if (!s) return r.fallback()
    if (!fam) return served(r, { family: null, siblings: [] })
    const { studentIds: _ids, ...record } = fam
    return served(r, {
      family: record,
      siblings: w.students.filter((k) => k.familyId === fam.id && k.studentId !== s.studentId).map((k) => ({ studentId: k.studentId, studentName: k.fullName, gradeLevel: k.currentGradeLevel, status: 'active' })),
    })
  })
}
