/**
 * MSW scenarios for the Finance review screens, one per manifest state, keyed
 * `<screen id>:<state>` (scripts/design-parity/manifests/manifest.finance.json).
 *
 * Every scenario serves the same school (finance-review.ts) through the real
 * endpoints, so a screen reads what the backend would send. `loading` never
 * answers, `error` is a 500 with the backend error envelope, `offline` drops
 * the connection. States that are only on-screen (selected, bulk, confirm,
 * paying...) reuse the default data.
 */

import { delay, http, HttpResponse, type RequestHandler } from 'msw'
import { REVIEW_IDS, REVIEW_TODAY, bsAd, isLive } from '../fixtures/finance-review'
import {
  NAMED_INDEX,
  dashboardSummary,
  familyOpenInvoices,
  familyPaid,
  familySummary,
  freshSchool,
  invoiceTotals,
  ledgerOf,
  paymentsSummary,
  quietDay,
  receiptOf,
  reviewWorld,
  reviewWorldAaravPaid,
  reviewWorldBig,
  reversePayment,
  statementOf,
  studentAccountsSummary,
  paidUp,
  unbilledSchool,
  voidInvoice,
  withCreditNote,
  withPlan,
  withoutBilling,
  type ReviewWorld,
} from '../fixtures/finance-review'
import type { Invoice, Payment } from '@aibrains/shared-types'

const SCHOOL = REVIEW_IDS.schoolId
const API = '/api'
const fin = `${API}/finance/schools/:schoolId`

const errorBody = (path = `/api/finance/schools/${SCHOOL}`) => ({
  statusCode: 500,
  errorCode: 'INTERNAL_ERROR',
  message: 'Something went wrong on our side. Try again in a minute.',
  timestamp: `${REVIEW_TODAY}T10:48:00.000Z`,
  requestId: 'req-review-0001',
  path,
})

const notFound = (what: string) => HttpResponse.json({ statusCode: 404, errorCode: 'NOT_FOUND', message: `${what} not found`, timestamp: `${REVIEW_TODAY}T10:48:00.000Z`, requestId: 'req-review-0002', path: API }, { status: 404 })

function listOf<T>(rows: readonly T[], url: URL) {
  const limit = Math.max(1, Number(url.searchParams.get('limit')) || 100)
  const start = Number(url.searchParams.get('cursor')) || 0
  const items = rows.slice(start, start + limit)
  const hasMore = start + limit < rows.length
  return { items, hasMore, ...(hasMore ? { lastEvaluatedKey: String(start + limit) } : {}) }
}

const csv = (url: URL, key: string) => (url.searchParams.get(key) ?? '').split(',').filter(Boolean)
const flag = (url: URL, key: string) => url.searchParams.get(key) === 'true'
const norm = (s: string) => s.toLowerCase()
const bsKey = (iso: string) => iso.slice(0, 10)

function paymentRows(w: ReviewWorld, url: URL): Payment[] {
  const status = csv(url, 'status')
  const gateway = url.searchParams.get('gateway')
  const invoiceId = url.searchParams.get('invoiceId')
  const studentId = url.searchParams.get('studentId')
  const familyId = url.searchParams.get('familyId')
  const from = url.searchParams.get('dateFrom')
  const to = url.searchParams.get('dateTo')
  const search = norm(url.searchParams.get('search') ?? '')
  const grade = url.searchParams.get('gradeLevel')
  return w.payments
    .filter((p) => (!status.length || status.includes(p.status)) && (!gateway || p.gateway === gateway) && (!studentId || p.studentId === studentId) && (!familyId || p.familyId === familyId) && (!grade || p.gradeLevel === grade))
    .filter((p) => !invoiceId || p.invoiceId === invoiceId || (p.applications ?? []).some((a) => a.targetType === 'invoice' && a.invoiceId === invoiceId))
    .filter((p) => (!from || bsKey(p.paidAt ?? p.createdAt) >= from.slice(0, 10)) && (!to || bsKey(p.paidAt ?? p.createdAt) <= to.slice(0, 10)))
    .filter((p) => !search || norm(`${p.studentName ?? ''} ${p.receiptNumber ?? ''} ${p.payerName ?? ''}`).includes(search))
    .sort((a, b) => (b.paidAt ?? b.createdAt).localeCompare(a.paidAt ?? a.createdAt) || (b.receiptNumber ?? '').localeCompare(a.receiptNumber ?? ''))
}

function invoiceRows(w: ReviewWorld, url: URL): Invoice[] {
  const status = csv(url, 'status')
  const studentId = url.searchParams.get('studentId')
  const familyId = url.searchParams.get('familyId')
  const term = norm(url.searchParams.get('searchTerm') ?? url.searchParams.get('search') ?? '')
  const from = url.searchParams.get('dueDateFrom')
  const to = url.searchParams.get('dueDateTo')
  const year = url.searchParams.get('academicYear')
  const kids = familyId ? new Set(w.students.filter((s) => s.familyId === familyId).map((s) => s.studentId)) : undefined
  return w.invoices
    .filter((i) => (!status.length || status.includes(i.status)) && (!studentId || i.studentId === studentId) && (!kids || kids.has(i.studentId)) && (!year || i.academicYear === year))
    .filter((i) => !term || norm(`${i.studentName ?? ''} ${i.invoiceNumber}`).includes(term))
    .filter((i) => (!from || i.dueDate >= from.slice(0, 10)) && (!to || i.dueDate <= to.slice(0, 10)))
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate) || b.invoiceNumber.localeCompare(a.invoiceNumber))
}

function accountRows(w: ReviewWorld, url: URL) {
  const q = url.searchParams
  const studentId = q.get('studentId')
  const familyId = q.get('familyId')
  const grade = q.get('gradeLevel')
  const search = norm(q.get('search') ?? '')
  const minLate = Number(q.get('minDaysLate')) || 0
  const sort = q.get('sort')
  const onAgreement = new Set(w.agreements.filter((a) => a.status === 'active').flatMap((a) => (a as { studentIds?: string[] }).studentIds ?? []))
  let rows = w.accounts.filter((a) => (!studentId || a.studentId === studentId) && (!familyId || a.familyId === familyId) && (!grade || a.gradeLevel === grade))
  if (search) rows = rows.filter((a) => norm(`${a.studentName ?? ''} ${a.studentNumber ?? ''}`).includes(search))
  if (flag(url, 'hasOutstandingBalance')) rows = rows.filter((a) => a.balance > 0)
  if (flag(url, 'late')) rows = rows.filter((a) => (a.daysLate ?? 0) > 30)
  if (flag(url, 'over60')) rows = rows.filter((a) => (a.daysLate ?? 0) > 60)
  if (flag(url, 'previousDues')) rows = rows.filter((a) => (a.openingBalanceRemaining ?? 0) > 0)
  if (flag(url, 'onAgreement')) rows = rows.filter((a) => onAgreement.has(a.studentId))
  if (flag(url, 'neverPaid')) rows = rows.filter((a) => a.totalPaid === 0)
  if (minLate) rows = rows.filter((a) => (a.daysLate ?? 0) >= minLate)
  const byName = (a: { studentName?: string }, b: { studentName?: string }) => (a.studentName ?? '').localeCompare(b.studentName ?? '')
  if (sort === 'followUp' || sort === 'daysLate') rows = rows.filter((a) => (a.overdueAmount ?? 0) > 0).sort((a, b) => (b.daysLate ?? 0) - (a.daysLate ?? 0) || (b.overdueAmount ?? 0) - (a.overdueAmount ?? 0) || byName(a, b))
  else if (sort === 'overdueAmount') rows = rows.filter((a) => (a.overdueAmount ?? 0) > 0).sort((a, b) => (b.overdueAmount ?? 0) - (a.overdueAmount ?? 0) || byName(a, b))
  else if (sort === 'owed') rows = [...rows].sort((a, b) => b.balance - a.balance || byName(a, b))
  else if (sort === 'lastPayment') rows = [...rows].sort((a, b) => (b.lastPaymentDate ?? '').localeCompare(a.lastPaymentDate ?? '') || byName(a, b))
  else rows = [...rows].sort(byName)
  return { rows, ranked: sort === 'followUp' || sort === 'daysLate' || sort === 'overdueAmount' }
}

function accountFamilies(w: ReviewWorld) {
  const out = new Map<string, { familyId: string; name: string; owed: number; members: Array<{ studentId: string; name: string; gradeLevel?: string; owed: number }> }>()
  for (const a of w.accounts) {
    const fam = w.families.find((f) => f.id === a.familyId)
    if (!fam || a.balance <= 0) continue
    const row = out.get(fam.id) ?? { familyId: fam.id, name: fam.name, owed: 0, members: [] }
    row.owed += a.balance
    row.members.push({ studentId: a.studentId, name: a.studentName ?? '', gradeLevel: a.gradeLevel, owed: a.balance })
    out.set(fam.id, row)
  }
  return [...out.values()].sort((a, b) => b.owed - a.owed || a.name.localeCompare(b.name))
}

function billableFor(w: ReviewWorld, grade: string) {
  return w.feeStructures.filter((f) => f.isActive !== false && (f.gradeLevels.length === 0 || f.gradeLevels.includes(grade)))
}

function bulkPreview(w: ReviewWorld, url: URL) {
  const ids = csv(url, 'studentIds')
  const grades = csv(url, 'gradeLevels')
  const period = url.searchParams.get('billingPeriod') ?? `${w.invoices.find((i) => i.billingPeriod)?.billingPeriod?.split(' ')[0] ?? 'Poush'} 2083`
  const picked = w.students.filter((s) => (ids.length ? ids.includes(s.studentId) : grades.length ? grades.includes(s.currentGradeLevel) : true))
  const rows = picked.map((s) => {
    const fees = billableFor(w, s.currentGradeLevel).filter((f) => f.feeType === 'tuition')
    const dup = w.invoices.find((i) => i.studentId === s.studentId && isLive(i) && i.billingPeriod === period)
    const total = fees.reduce((a, f) => a + f.amount, 0)
    const status = !fees.length ? ('no_applicable_fees' as const) : dup ? ('duplicate' as const) : ('billable' as const)
    return { s, status, total, dup }
  })
  const billable = rows.filter((r) => r.status === 'billable')
  return {
    studentCount: picked.length,
    eligibleCount: billable.length,
    duplicateCount: rows.filter((r) => r.status === 'duplicate').length,
    estimatedDurationSec: Math.max(1, Math.ceil(billable.length * 0.3)),
    studentsWithBalance: w.accounts.filter((a) => a.balance > 0 && picked.some((s) => s.studentId === a.studentId)).length,
    studentsNotBilledThisPeriod: billable.length,
    studentsNewAdmission: 0,
    noApplicableFeesCount: rows.filter((r) => r.status === 'no_applicable_fees').length,
    agreementBlockedCount: 0,
    duplicates: rows.filter((r) => r.dup).map((r) => ({ studentId: r.s.studentId, invoiceId: r.dup!.id, invoiceNumber: r.dup!.invoiceNumber, status: r.dup!.status })),
    totals: { invoices: billable.length, students: billable.length, total: billable.reduce((a, r) => a + r.total, 0) },
    // `detail=lines`: what the server would bill each student, named, as Bill students flips through them.
    ...(url.searchParams.get('detail') === 'lines' && {
      students: rows.map((r) => ({
        studentId: r.s.studentId,
        studentName: r.s.fullName,
        gradeLevel: r.s.currentGradeLevel,
        billingSource: 'standard' as const,
        status: r.status,
        ...(r.dup && { duplicateInvoice: { invoiceId: r.dup.id, invoiceNumber: r.dup.invoiceNumber, status: r.dup.status } }),
        lines: billableFor(w, r.s.currentGradeLevel)
          .filter((f) => f.feeType === 'tuition')
          .map((f) => ({ feeStructureId: f.id, kind: 'fee' as const, name: f.name, amount: f.amount, discount: 0, taxAmount: 0, total: f.amount })),
        total: r.total,
      })),
    }),
  }
}

function dueByDate(w: ReviewWorld, url: URL) {
  const from = (url.searchParams.get('from') ?? '').slice(0, 10)
  const to = (url.searchParams.get('to') ?? '9999-12-31').slice(0, 10)
  const days = new Map<string, { openAmount: number; invoices: Invoice[] }>()
  for (const i of w.invoices) {
    if (!isLive(i) || i.amountDue <= 0 || i.dueDate < from || i.dueDate > to) continue
    const d = days.get(i.dueDate) ?? { openAmount: 0, invoices: [] }
    d.openAmount += i.amountDue
    d.invoices.push(i)
    days.set(i.dueDate, d)
  }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dueDate, d]) => ({ dueDate, openAmount: d.openAmount, invoiceCount: d.invoices.length, studentCount: new Set(d.invoices.map((i) => i.studentId)).size, invoices: d.invoices }))
}

function feeUsage(w: ReviewWorld) {
  const year = w.invoices[0]?.academicYear ?? '2083/84'
  const items = w.feeStructures.map((f) => {
    const lines = w.invoices.filter(isLive).filter((i) => i.status !== 'draft').flatMap((i) => i.lineItems.filter((l) => l.feeStructureId === f.id).map((l) => ({ i, l })))
    const billed = lines.reduce((a, x) => a + x.l.total, 0)
    const paid = lines.reduce((a, x) => a + (x.i.grandTotal ? (x.l.total * x.i.amountPaid) / x.i.grandTotal : 0), 0)
    const drafts = w.invoices.filter((i) => i.status === 'draft' && i.lineItems.some((l) => l.feeStructureId === f.id))
    return {
      familyId: f.id, feeStructureIds: [f.id], currentFeeStructureId: f.id, invoices: new Set(lines.map((x) => x.i.id)).size, students: new Set(lines.map((x) => x.i.studentId)).size,
      billed: Math.round(billed), paid: Math.round(paid), drafts: drafts.length, draftTotal: drafts.reduce((a, i) => a + i.grandTotal, 0), draftsAtOldVersion: 0, neverBilled: lines.length === 0 && drafts.length === 0,
    }
  })
  return { schoolId: SCHOOL, academicYear: year, items, truncated: false }
}

export function financeHandlers(w: ReviewWorld, extra: { initiate?: 'redirect'; verify?: Payment | 'pending'; issueNever?: boolean } = {}): RequestHandler[] {
  const family = (id: string) => w.families.find((f) => f.id === id)
  const studentOf = (id: string) => w.students.find((s) => s.studentId === id)
  const accountOf = (id: string) => w.accounts.find((a) => a.id === id)
  const stamp = `${w.today}T10:48:00.000Z`
  const paymentById = (id: string) => w.payments.find((p) => p.id === id)

  return [
    // Invoices
    http.get(`${fin}/invoices/totals`, ({ request }) => {
      const url = new URL(request.url)
      const by = url.searchParams.get('by')
      if (by === 'dueDate') {
        const items = dueByDate(w, url)
        return HttpResponse.json({ schoolId: SCHOOL, from: url.searchParams.get('from'), to: url.searchParams.get('to'), asOf: stamp, items: items.map(({ invoices: _i, ...row }) => row), totalOpen: items.reduce((a, r) => a + r.openAmount, 0), truncated: false })
      }
      if (by === 'forecast') {
        const items = dueByDate(w, url).map((d) => {
          const risky = d.invoices.filter((i) => (w.accounts.find((a) => a.studentId === i.studentId)?.daysLate ?? 0) > 30).reduce((a, i) => a + i.amountDue, 0)
          return { dueDate: d.dueDate, openAmount: d.openAmount, likelyOnTime: d.openAmount - risky, atRisk: risky, invoiceCount: d.invoiceCount }
        })
        const live = w.invoices.filter(isLive)
        return HttpResponse.json({ items, schoolOnTimeShare: live.length ? Math.round((live.filter((i) => i.amountDue === 0).length / live.length) * 100) / 100 : 0, atRiskFamilies: new Set(w.accounts.filter((a) => (a.daysLate ?? 0) > 30).map((a) => a.familyId)).size, asOf: stamp, truncated: false })
      }
      if (by === 'unbilled') {
        const billed = new Set(w.invoices.filter(isLive).map((i) => i.studentId))
        const items = w.students.filter((s) => !billed.has(s.studentId)).map((s) => {
          const fees = billableFor(w, s.currentGradeLevel).filter((f) => f.feeType === 'tuition')
          return { studentId: s.studentId, studentName: s.fullName, gradeLevel: s.currentGradeLevel, fees: fees.map((f) => ({ feeStructureId: f.id, name: f.name, estimatedAmount: f.amount })), estimatedAmount: fees.reduce((a, f) => a + f.amount, 0) }
        })
        return HttpResponse.json({ period: url.searchParams.get('period') ?? '', academicYear: url.searchParams.get('academicYear') ?? '2083/84', items, estimatedTotal: items.reduce((a, r) => a + r.estimatedAmount, 0), truncated: false })
      }
      return HttpResponse.json(invoiceTotals(w))
    }),
    http.get(`${fin}/invoices/bulk-preview`, ({ request }) => HttpResponse.json(bulkPreview(w, new URL(request.url)))),
    http.post(`${fin}/invoices/preview`, () => HttpResponse.json({ lines: [], total: 0, notices: [], blockers: [] })),
    http.post(`${fin}/invoices/bulk-generate`, async ({ request }) => {
      const body = (await request.json().catch(() => ({}))) as { studentIds?: string[] }
      const drafts = w.invoices.filter((i) => i.status === 'draft')
      const ids = (body.studentIds?.length ? drafts.filter((i) => body.studentIds!.includes(i.studentId)) : drafts).map((i) => i.id)
      return HttpResponse.json({ generated: ids.length, skipped: 0, errors: [], resolvedStudentCount: ids.length, invoiceIds: ids, skippedStudents: [] })
    }),
    http.post(`${fin}/invoices/bulk-issue`, async ({ request }) => {
      if (extra.issueNever) await delay('infinite')
      const body = (await request.json().catch(() => ({ invoiceIds: [] }))) as { invoiceIds?: string[] }
      const drafts = w.invoices.filter((i) => i.status === 'draft').length
      return HttpResponse.json({ issued: body.invoiceIds?.length ?? drafts, failed: 0 })
    }),
    http.post(`${fin}/invoices/bulk-cancel-drafts`, () => {
      const drafts = w.invoices.filter((i) => i.status === 'draft')
      return HttpResponse.json({ matched: drafts.length, cancelled: 0, dryRun: true, sample: drafts.slice(0, 10).map((i) => i.invoiceNumber) })
    }),
    http.get(`${fin}/invoices`, ({ request }) => HttpResponse.json(listOf(invoiceRows(w, new URL(request.url)), new URL(request.url)))),
    http.get(`${fin}/invoices/:invoiceId/payments`, ({ params }) => HttpResponse.json(w.payments.filter((p) => p.invoiceId === params.invoiceId || (p.applications ?? []).some((a) => a.targetType === 'invoice' && a.invoiceId === params.invoiceId)))),
    http.get(`${fin}/invoices/:invoiceId/provenance`, () => HttpResponse.json({ source: 'standard', agreementId: null })),
    http.get(`${fin}/invoices/:invoiceId`, ({ params }) => {
      const found = w.invoices.find((i) => i.id === params.invoiceId)
      return found ? HttpResponse.json(found) : notFound('Invoice')
    }),

    // Payments
    http.get(`${fin}/payments/summary`, ({ request }) => {
      const url = new URL(request.url)
      return url.searchParams.get('view') === 'drawer' ? HttpResponse.json({ items: [] }) : HttpResponse.json(paymentsSummary(w))
    }),
    http.get(`${fin}/payments`, ({ request }) => HttpResponse.json(listOf(paymentRows(w, new URL(request.url)), new URL(request.url)))),
    http.post(`${fin}/payments/manual`, async ({ request }) => {
      const body = (await request.json().catch(() => ({}))) as { amount?: number; gateway?: Payment['gateway'] }
      const base = w.payments[0]
      return HttpResponse.json({ ...base, id: base.id, amount: body.amount ?? base.amount, gateway: body.gateway ?? base.gateway }, { status: 201 })
    }),
    http.post(`${fin}/payments/initiate`, () =>
      HttpResponse.json({ paymentSessionId: 'sess-review-0001', redirectUrl: 'https://rc-epay.esewa.com.np/api/epay/main/v2/form', expiresAt: `${w.today}T11:18:00.000Z`, method: 'form_post', formData: { amount: '8640' } }),
    ),
    http.post(`${fin}/payments/:paymentId/void`, ({ params }) => HttpResponse.json({ ...(paymentById(String(params.paymentId)) ?? w.payments[0]), status: 'cancelled' })),
    http.post(`${fin}/payments/:paymentId/refund`, ({ params }) => HttpResponse.json({ ...(paymentById(String(params.paymentId)) ?? w.payments[0]), status: 'refunded' })),
    http.get(`${API}/finance/payments/verify/:sessionId`, () => {
      const p = extra.verify && extra.verify !== 'pending' ? extra.verify : w.payments[0]
      const inv = w.invoices.find((i) => i.id === p.invoiceId) ?? w.invoices.find(isLive)!
      return HttpResponse.json({
        payment: p,
        invoice: { id: inv.id, invoiceNumber: inv.invoiceNumber, status: inv.status, amountDue: inv.amountDue, grandTotal: inv.grandTotal },
        receipt: receiptOf(w, p),
        status: 'completed',
      })
    }),
    http.get(`${API}/finance/payments/:paymentId/receipt`, ({ params }) => {
      const p = paymentById(String(params.paymentId))
      return p ? HttpResponse.json(receiptOf(w, p)) : notFound('Receipt')
    }),
    http.get(`${API}/finance/payments/:paymentId`, ({ params }) => {
      const p = paymentById(String(params.paymentId))
      return p ? HttpResponse.json(p) : notFound('Payment')
    }),
    http.get(`${fin}/payment-gateways/admin`, () => HttpResponse.json(w.gateways.map((g) => ({ ...g, schoolId: SCHOOL, credentials: {}, createdAt: stamp, updatedAt: stamp })))),
    http.get(`${fin}/payment-gateways`, () => HttpResponse.json(w.gateways.filter((g) => g.isEnabled !== false))),

    // Accounts
    http.get(`${fin}/student-accounts/summary`, () => HttpResponse.json(studentAccountsSummary(w))),
    http.get(`${fin}/student-accounts`, ({ request }) => {
      const url = new URL(request.url)
      if (url.searchParams.get('view') === 'families') return HttpResponse.json(listOf(accountFamilies(w), url))
      const { rows, ranked } = accountRows(w, url)
      return HttpResponse.json(ranked ? { items: rows.slice(0, 100), hasMore: false } : listOf(rows, url))
    }),
    http.get(`${fin}/student-accounts/:accountId/ledger`, ({ params, request }) => (accountOf(String(params.accountId)) ? HttpResponse.json(listOf(ledgerOf(w, String(params.accountId)), new URL(request.url))) : notFound('Account'))),
    http.get(`${fin}/student-accounts/:accountId/statement`, ({ params }) => (accountOf(String(params.accountId)) ? HttpResponse.json(statementOf(w, String(params.accountId))) : notFound('Account'))),
    http.get(`${fin}/student-accounts/:accountId`, ({ params }) => accountOf(String(params.accountId)) ? HttpResponse.json(accountOf(String(params.accountId))) : notFound('Account')),
    http.get(`${fin}/families/:familyId/open-invoices`, ({ params }) => (family(String(params.familyId)) ? HttpResponse.json(familyOpenInvoices(w, String(params.familyId))) : notFound('Family'))),
    http.get(`${fin}/families/:familyId/summary`, ({ params }) => (family(String(params.familyId)) ? HttpResponse.json(familySummary(w, String(params.familyId))) : notFound('Family'))),
    http.get(`${fin}/dashboard/summary`, () => HttpResponse.json(dashboardSummary(w))),

    // Setup
    http.get(`${fin}/fee-structures/usage`, ({ request }) => {
      const view = new URL(request.url).searchParams.get('view')
      if (view === 'duplicates') return HttpResponse.json({ items: [], truncated: false })
      if (view === 'cleanup') return HttpResponse.json({ items: [], truncated: false })
      return HttpResponse.json(feeUsage(w))
    }),
    http.get(`${fin}/fee-structures/:id/versions`, () => HttpResponse.json({ items: [] })),
    http.get(`${fin}/fee-structures/:id`, ({ params }) => {
      const f = w.feeStructures.find((x) => x.id === params.id)
      return f ? HttpResponse.json(f) : notFound('Fee')
    }),
    http.get(`${fin}/fee-structures`, ({ request }) => {
      const url = new URL(request.url)
      const type = url.searchParams.get('feeType')
      return HttpResponse.json(listOf(w.feeStructures.filter((f) => !type || f.feeType === type), url))
    }),
    http.get(`${fin}/discount-rules`, ({ request }) => HttpResponse.json(listOf(w.discountRules, new URL(request.url)))),
    http.get(`${fin}/agreements`, ({ request }) => {
      const url = new URL(request.url)
      if (url.searchParams.get('view') === 'summary') {
        return HttpResponse.json({ asOf: stamp, inForce: { agreements: 0, students: 0, families: 0 }, money: { agreed: 0, billed: 0, collected: 0, outstanding: 0, notYetBilled: 0 }, counts: { draft: 0, behind: 0, notBilledYet: 0, endingIn30Days: 0, studentLeftSchool: 0, ended: 0 }, byMonth: [], arrears: { total: 0, agreements: [] }, belowStandard: { total: 0, agreements: [] } })
      }
      return HttpResponse.json(listOf(w.agreements, url))
    }),

    // Follow-up
    http.get(`${fin}/credit-notes`, ({ request }) => {
      const url = new URL(request.url)
      const status = url.searchParams.get('status')
      const studentId = url.searchParams.get('studentId')
      return HttpResponse.json(listOf(w.creditNotes.filter((c) => (!status || c.status === status) && (!studentId || c.studentId === studentId)), url))
    }),
    http.get(`${fin}/collection-notes`, ({ request }) => {
      const url = new URL(request.url)
      const studentId = url.searchParams.get('studentId')
      return HttpResponse.json(listOf(w.notes.filter((n) => !studentId || n.studentId === studentId), url))
    }),
    http.get(`${fin}/instalment-plans`, ({ request }) => {
      const url = new URL(request.url)
      const studentId = url.searchParams.get('studentId')
      return HttpResponse.json(listOf(w.plans.filter((p) => !studentId || p.studentId === studentId), url))
    }),
    http.get(`${fin}/refunds`, ({ request }) => {
      const url = new URL(request.url)
      const status = url.searchParams.get('status')
      const paymentId = url.searchParams.get('paymentId')
      return HttpResponse.json(listOf(w.refunds.filter((r) => (!status || r.status === status) && (!paymentId || r.paymentId === paymentId)), url))
    }),
    http.get(`${fin}/refunds/:refundId`, ({ params }) => {
      const r = w.refunds.find((x) => x.id === params.refundId)
      return r ? HttpResponse.json(r) : notFound('Refund')
    }),
    http.post(`${fin}/credit-notes`, async ({ request }) => HttpResponse.json({ ...(w.creditNotes[0] ?? {}), ...((await request.json().catch(() => ({}))) as object) }, { status: 201 })),
    http.post(`${fin}/collection-notes`, async ({ request }) => HttpResponse.json({ id: 'note-review-0001', schoolId: SCHOOL, createdAt: stamp, createdBy: REVIEW_IDS.accountant.id, ...((await request.json().catch(() => ({}))) as object) }, { status: 201 })),
    http.post(`${fin}/instalment-plans`, async ({ request }) => HttpResponse.json({ id: 'plan-review-0001', schoolId: SCHOOL, ...((await request.json().catch(() => ({}))) as object) }, { status: 201 })),
    http.post(`${fin}/refunds`, async ({ request }) => HttpResponse.json({ id: 'refund-review-0001', schoolId: SCHOOL, status: 'requested', createdAt: stamp, updatedAt: stamp, ...((await request.json().catch(() => ({}))) as object) }, { status: 201 })),
    http.get(`${API}/finance/jobs/:jobId`, ({ params }) => HttpResponse.json({ jobId: params.jobId, status: 'completed', result: { generated: w.invoices.filter((i) => i.status === 'draft').length } })),

    // Academics and identity reads the finance screens lean on
    http.get(`${API}/academics/students/grade-counts`, () => {
      const counts = new Map<string, number>()
      for (const s of w.students) counts.set(s.currentGradeLevel, (counts.get(s.currentGradeLevel) ?? 0) + 1)
      return HttpResponse.json({ counts: [...counts.entries()].sort(([a], [b]) => Number(a) - Number(b)).map(([gradeLevel, count]) => ({ gradeLevel, count })) })
    }),
    http.get(`${API}/academics/students/:studentId/family`, ({ params }) => {
      const s = studentOf(String(params.studentId))
      const fam = s && family(s.familyId)
      if (!s || !fam) return HttpResponse.json({ family: null, siblings: [] })
      const { studentIds: _ids, ...record } = fam
      return HttpResponse.json({ family: record, siblings: w.students.filter((k) => k.familyId === fam.id && k.studentId !== s.studentId).map((k) => ({ studentId: k.studentId, studentName: k.fullName, gradeLevel: k.currentGradeLevel, status: 'active' })) })
    }),
    http.get(`${API}/academics/students/:studentId`, ({ params }) => {
      const s = studentOf(String(params.studentId))
      return s ? HttpResponse.json({ studentId: s.studentId, firstName: s.firstName, lastName: s.lastName, fullName: s.fullName }) : notFound('Student')
    }),
    http.get(`${API}/academics/students`, ({ request }) => {
      const url = new URL(request.url)
      const term = norm(url.searchParams.get('search') ?? '')
      const rows = w.students.filter((s) => !term || norm(`${s.fullName} ${s.studentNumber}`).includes(term)).map((s) => ({ studentId: s.studentId, firstName: s.firstName, lastName: s.lastName, fullName: s.fullName, studentNumber: s.studentNumber, currentGradeLevel: s.currentGradeLevel, status: 'active' }))
      return HttpResponse.json(listOf(rows, url))
    }),
    http.get(`${API}/academics/schools/:schoolId/families/:familyId/members`, ({ params }) => HttpResponse.json({ items: w.students.filter((s) => s.familyId === params.familyId).map((s) => ({ familyId: s.familyId, studentId: s.studentId, studentName: s.fullName, addedBy: REVIEW_IDS.admin.id, createdAt: stamp })) })),
    http.get(`${API}/academics/schools/:schoolId/families`, ({ request }) => HttpResponse.json(listOf(w.families.map(({ studentIds: _ids, ...f }) => f), new URL(request.url)))),
    http.get(`${API}/schools/:schoolId/academic-years/current`, () => HttpResponse.json(academicYear(w))),
    http.get(`${API}/schools/:schoolId/academic-years/:yearId/grading-periods`, () => HttpResponse.json({ items: [{ termId: 'term-2083-2', yearId: REVIEW_IDS.academicYearId, name: 'Term 2', termType: 'term', isActive: true, startDate: bsAd(8, 1), endDate: bsAd(12, 30) }] })),
    http.get(`${API}/schools/:schoolId/academic-years`, () => HttpResponse.json({ items: [academicYear(w)], hasMore: false })),
    http.get(`${API}/users/:id/display-name`, ({ params }) => {
      const staff = Object.values({ a: REVIEW_IDS.accountant, p: REVIEW_IDS.principal, d: REVIEW_IDS.admin, v: REVIEW_IDS.vp }).find((u) => u.id === params.id)
      return HttpResponse.json({ userId: params.id, displayName: staff?.name ?? 'School staff' })
    }),
  ]
}

function academicYear(w: ReviewWorld) {
  return { yearId: REVIEW_IDS.academicYearId, name: '2083/84', status: 'active', isCurrent: true, startDate: bsAd(1, 1, 2083), endDate: bsAd(12, 30, 2083), today: w.today }
}

const everything = (resolver: () => Response | Promise<Response>): RequestHandler[] => [http.all(`${API}/*`, resolver)]
const never = () => everything(async () => { await delay('infinite'); return HttpResponse.json({}) })
const failing = () => everything(() => HttpResponse.json(errorBody(), { status: 500 }))
const dropped = () => everything(() => HttpResponse.error())

export interface Focus {
  aarav: { studentId: string; accountId: string; familyId: string; poushInvoiceId: string; paymentId: string }
  aayushmaAccountId: string
  statementEmptyAccountId: string
  siblings: { aditiAccountId: string }
}

export function financeFocus(): Focus {
  const a = reviewWorld()
  const b = reviewWorldAaravPaid()
  const aarav = a.students[NAMED_INDEX.aarav]
  return {
    aarav: {
      studentId: aarav.studentId,
      accountId: aarav.accountId,
      familyId: aarav.familyId,
      poushInvoiceId: a.invoices.find((i) => i.invoiceNumber === 'INV-2083-0533')!.id,
      paymentId: b.payments.find((p) => p.receiptNumber === 'R-1189')!.id,
    },
    aayushmaAccountId: a.students[NAMED_INDEX.aayushma].accountId,
    statementEmptyAccountId: a.students[NAMED_INDEX.sujal].accountId,
    siblings: { aditiAccountId: a.students[NAMED_INDEX.aditi].accountId },
  }
}

const STATES = ['loading', 'error', 'offline'] as const
const generic = { loading: never, error: failing, offline: dropped }

function screen(id: string, states: Record<string, () => RequestHandler[] | ReviewWorld>): Record<string, RequestHandler[]> {
  const out: Record<string, RequestHandler[]> = {}
  for (const [state, build] of Object.entries(states)) {
    const key = `finance-${id}:${state}`
    if ((STATES as readonly string[]).includes(state)) {
      out[key] = generic[state as (typeof STATES)[number]]()
      continue
    }
    const made = build()
    out[key] = Array.isArray(made) ? made : financeHandlers(made)
  }
  return out
}

const A = () => reviewWorld()
const B = () => reviewWorldAaravPaid()
const big = () => reviewWorldBig()
const aarav = () => NAMED_INDEX.aarav

const none = () => [] as RequestHandler[]

const withFamilyBilling = (w: ReviewWorld, familyId: string) => w.students.filter((s) => s.familyId === familyId).map((s) => s.studentId)

export const financeScenarios: Record<string, RequestHandler[]> = {
  ...screen('overview-home', { default: A, empty: () => freshSchool(A()), loading: none, error: none, offline: none, big }),

  // Counter: `student` is a student already picked; `paid` and `duplicate` follow the 9:41 receipt for the Sharma family
  // (Aditi still owes, so a second payment inside ten minutes warns). `empty` is a school where nobody owes anything.
  ...screen('counter-take-payment', { default: A, student: A, paid: B, duplicate: B, error: none, offline: none, empty: () => paidUp(A()), loading: none, big }),

  ...screen('billing-invoices', { default: A, selected: A, bulk: A, empty: () => unbilledSchool(A()), loading: none, error: none, offline: none, big }),

  ...screen('billing-invoice', { default: A, paid: B, voided: () => voidInvoice(A(), 'INV-2083-0533'), loading: none, error: none, offline: none }),

  // Bill students: `empty` has no fees set up to bill; `issuing` never answers the bulk-issue call.
  ...screen('billing-bill-students', {
    default: A,
    empty: () => freshSchool(A()),
    error: none,
    issuing: () => financeHandlers(A(), { issueNever: true }),
    issued: A,
    loading: none,
    offline: none,
    big,
  }),

  ...screen('payments-payments', { default: B, selected: B, empty: () => quietDay(A()), loading: none, error: none, offline: none, big }),

  ...screen('payments-receipt', { default: B, refunded: () => reversePayment(B(), 'R-1189', 'refunded'), voided: () => reversePayment(B(), 'R-1189', 'cancelled'), loading: none, error: none, offline: none }),

  ...screen('payments-refund', { default: B, confirm: B, error: none, offline: none, loading: none }),

  ...screen('accounts-accounts', { default: A, selected: A, bulk: A, empty: () => paidUp(A()), loading: none, error: none, offline: none, big }),

  // Statement of Aarav Sharma. `waiting` is a credit note proposed and not yet approved, `plan` an agreed plan on his balance,
  // `credit` an approved scholarship credit larger than the bill, `empty` a student who was never billed (Sujal).
  ...screen('accounts-statement', {
    default: A,
    waiting: () => withCreditNote(A(), aarav(), 350, { id: 'sibling', description: 'Sibling discount, Poush', type: 'adjustment', proposed: true }),
    plan: () => withPlan(A(), aarav(), 'agreed'),
    credit: () => withCreditNote(A(), aarav(), 6800, { id: 'scholarship', description: 'Merit scholarship, Term 2', type: 'scholarship' }),
    empty: () => {
      const w = A()
      return withoutBilling(w, [w.students[NAMED_INDEX.sujal].studentId])
    },
    loading: none,
    error: none,
    offline: none,
  }),

  // Payment plan of Aayushma Mangsir: `approval` is the plan proposed and waiting for the principal, `agreed` the approved one.
  ...screen('accounts-payment-plan', { default: A, approval: () => withPlan(A(), NAMED_INDEX.aayushma, 'waiting'), agreed: () => withPlan(A(), NAMED_INDEX.aayushma, 'agreed'), error: none, offline: none, loading: none }),

  ...screen('accounts-credit-note', { default: A, confirm: A, error: none, offline: none }),

  ...screen('setup-fees', { default: A, discounts: A, methods: A, empty: () => ({ ...freshSchool(A()), discountRules: [], gateways: [] }), loading: none, error: none, offline: none }),

  ...screen('reports-collections', { default: A, loading: none, empty: () => unbilledSchool(A()), error: none, offline: none, big }),

  // Parent screens: the Sharma family (Aarav 6,300 + Aditi 2,340). `paid` is the family after paying by eSewa, `empty` a family with no bills.
  ...screen('parent-fees', {
    default: A,
    paid: () => familyPaid(A(), A().students[aarav()].familyId),
    empty: () => withoutBilling(A(), withFamilyBilling(A(), A().students[aarav()].familyId)),
    loading: none,
    error: none,
    offline: none,
  }),

  ...screen('parent-pay', {
    default: A,
    paying: A,
    checking: () => [http.get(`${API}/finance/payments/verify/:sessionId`, async () => { await delay('infinite'); return HttpResponse.json({}) }), ...financeHandlers(A())],
    paid: () => {
      const w = familyPaid(A(), A().students[aarav()].familyId)
      const mine = w.payments.find((p) => p.receiptNumber === 'R-1190')!
      return financeHandlers(w, { verify: mine })
    },
    error: none,
    offline: none,
  }),
}
