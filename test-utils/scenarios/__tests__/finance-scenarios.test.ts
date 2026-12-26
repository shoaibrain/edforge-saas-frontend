import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { getResponse, type RequestHandler } from 'msw'
import { describe, expect, it } from 'vitest'
import type { ZodTypeAny } from 'zod'
import * as shared from '@aibrains/shared-types'
import { financeFocus, financeScenarios } from '../finance'
import { scenarioHandlers, scenarios } from '../index'
import {
  REVIEW_IDS,
  REVIEW_TODAY,
  aged,
  bsAd,
  dashboardSummary,
  familyPaid,
  invoiceTotals,
  isLive,
  paidUp,
  quietDay,
  reversePayment,
  reviewWorld,
  reviewWorldAaravPaid,
  reviewWorldBig,
  voidInvoice,
  type ReviewWorld,
} from '../../fixtures/finance-review'

const root = resolve(__dirname, '../../..')
const manifest: Array<{ id: string; states: string[] }> = JSON.parse(readFileSync(resolve(root, 'scripts/design-parity/manifests/manifest.finance.json'), 'utf8'))
const schemas = shared as unknown as Record<string, ZodTypeAny>
const S = REVIEW_IDS.schoolId
const focus = financeFocus()

const fin = (rest: string) => `/api/finance/schools/${S}/${rest}`
const list = (schema: string) => ({ schema, list: true })
const bare = (schema: string) => ({ schema, list: true, bare: true })
const one = (schema: string) => ({ schema, list: false })

interface Read { path: string; schema?: string; list?: boolean; bare?: boolean }
const read = (path: string, kind?: { schema: string; list: boolean; bare?: boolean }): Read => ({ path, ...kind })

const accountReads = (accountId: string): Read[] => [
  read(fin(`student-accounts/${accountId}`), one('billingAccountResponseSchema')),
  read(fin(`student-accounts/${accountId}/statement`), one('accountStatementResponseSchema')),
  read(fin(`student-accounts/${accountId}/ledger`), list('studentLedgerEntrySchema')),
  read(fin(`credit-notes?studentId=x`), list('creditNoteResponseSchema')),
  read(fin('instalment-plans'), list('instalmentPlanSchema')),
]

const main: Record<string, Read[]> = {
  'finance-overview-home': [read(fin('dashboard/summary'), one('dashboardSummarySchema')), read(fin('student-accounts?sort=followUp&include=payerContact'), list('billingAccountResponseSchema')), read(fin('payments/summary'), one('paymentsSummaryResponseSchema'))],
  'finance-counter-take-payment': [
    read(fin('student-accounts?search=Aarav'), list('billingAccountResponseSchema')),
    read(fin(`families/${focus.aarav.familyId}/open-invoices`)),
    read(fin(`payments?familyId=${focus.aarav.familyId}`), list('paymentResponseSchema')),
    read(fin('payment-gateways'), bare('paymentGatewayPublicConfigSchema')),
  ],
  'finance-billing-invoices': [read(fin('invoices'), list('invoiceResponseSchema')), read(fin('invoices/totals'), one('invoiceTotalsResponseSchema'))],
  'finance-billing-invoice': [read(fin(`invoices/${focus.aarav.poushInvoiceId}`), one('invoiceResponseSchema'))],
  'finance-billing-bill-students': [read(fin('invoices?status=draft'), list('invoiceResponseSchema')), read(fin('invoices/bulk-preview?selectionMode=grades&gradeLevels=6')), read(fin('fee-structures'), list('feeStructureResponseSchema'))],
  'finance-payments-payments': [read(fin('payments'), list('paymentResponseSchema')), read(fin('payments/summary'), one('paymentsSummaryResponseSchema'))],
  'finance-payments-receipt': [read(`/api/finance/payments/${focus.aarav.paymentId}/receipt`, one('receiptSchema')), read(`/api/finance/payments/${focus.aarav.paymentId}`, one('paymentResponseSchema'))],
  'finance-payments-refund': [read(`/api/finance/payments/${focus.aarav.paymentId}`, one('paymentResponseSchema')), read(fin('refunds'), list('refundRequestResponseSchema'))],
  'finance-accounts-accounts': [read(fin('student-accounts'), list('billingAccountResponseSchema')), read(fin('student-accounts/summary'), one('studentAccountSummarySchema'))],
  'finance-accounts-statement': accountReads(focus.aarav.accountId),
  'finance-accounts-payment-plan': [read(fin(`student-accounts/${focus.aayushmaAccountId}`), one('billingAccountResponseSchema')), read(fin('instalment-plans'), list('instalmentPlanSchema'))],
  'finance-accounts-credit-note': [read(fin(`student-accounts/${focus.aarav.accountId}`), one('billingAccountResponseSchema')), read(fin('credit-notes'), list('creditNoteResponseSchema'))],
  'finance-setup-fees': [read(fin('fee-structures'), list('feeStructureResponseSchema')), read(fin('discount-rules'), list('discountRuleResponseSchema')), read(fin('fee-structures/usage'), one('feeStructureUsageResponseSchema')), read(fin('payment-gateways'), bare('paymentGatewayPublicConfigSchema'))],
  'finance-reports-collections': [read(fin('invoices/totals'), one('invoiceTotalsResponseSchema')), read(fin('dashboard/summary'), one('dashboardSummarySchema')), read(fin('payments/summary'), one('paymentsSummaryResponseSchema'))],
  'finance-parent-fees': [read(fin(`families/${focus.aarav.familyId}/open-invoices`)), read(fin(`families/${focus.aarav.familyId}/summary`)), read(fin(`invoices?familyId=${focus.aarav.familyId}`), list('invoiceResponseSchema'))],
  'finance-parent-pay': [read(fin('payment-gateways'), bare('paymentGatewayPublicConfigSchema')), read(fin(`families/${focus.aarav.familyId}/open-invoices`)), read('/api/finance/payments/verify/sess-review-0001', one('verifyPaymentResponseSchema'))],
}

async function call(handlers: RequestHandler[], path: string) {
  const res = await getResponse(handlers, new Request(new URL(path, location.origin)))
  if (!res) throw new Error(`no handler for ${path}`)
  return res
}

describe('finance scenarios cover the manifest', () => {
  it('has a scenario for every manifest state and nothing else', () => {
    const expected = manifest.flatMap((m) => m.states.map((s) => `${m.id}:${s}`)).sort()
    expect(Object.keys(financeScenarios).sort()).toEqual(expected)
    expect(Object.keys(scenarios).sort()).toEqual(expected)
    expect(expected.length).toBe(107)
  })

  it('scenarioHandlers throws on an unknown name', () => {
    expect(() => scenarioHandlers('finance-nope:default')).toThrow(/Unknown scenario/)
    expect(scenarioHandlers('finance-overview-home:default').length).toBeGreaterThan(10)
  })

  it('names every scenario in the parity map', () => {
    const map = JSON.parse(readFileSync(resolve(root, 'scripts/design-parity/map.json'), 'utf8'))
    for (const m of manifest) if (map.screens[m.id] && map.screens[m.id].status !== 'not built yet') expect(map.screens[m.id].scenarios).toEqual(Object.fromEntries(m.states.map((s) => [s, `${m.id}:${s}`])))
  })
})

describe.each(manifest)('$id', ({ id, states }) => {
  it.each(states)('%s', async (state) => {
    const handlers = scenarios[`${id}:${state}`]
    expect(handlers.length).toBeGreaterThan(0)
    const first = main[id][0]
    if (state === 'loading') {
      const race = await Promise.race([call(handlers, first.path).then(() => 'answered'), new Promise((r) => setTimeout(() => r('waiting'), 50))])
      expect(race).toBe('waiting')
      return
    }
    if (state === 'offline') {
      expect((await call(handlers, first.path)).type).toBe('error')
      return
    }
    if (state === 'error') {
      const res = await call(handlers, first.path)
      expect(res.status).toBe(500)
      expect(await res.json()).toMatchObject({ statusCode: 500, errorCode: 'INTERNAL_ERROR', requestId: expect.any(String), path: expect.any(String) })
      return
    }
    for (const r of main[id]) {
      if (r.path.includes('/payments/verify/') && state !== 'paid') continue
      const res = await call(handlers, r.path)
      expect(res.status, r.path).toBe(200)
      const body = await res.json()
      if (!r.schema) continue
      const schema = schemas[r.schema]
      if (r.list) {
        const items = r.bare ? body : body.items
        expect(Array.isArray(items), r.path).toBe(true)
        if (!r.bare) expect(typeof body.hasMore).toBe('boolean')
        for (const item of items.slice(0, 300)) {
          const parsed = schema.safeParse(item)
          expect(parsed.success, `${r.path} ${parsed.success ? '' : JSON.stringify(parsed.error.issues.slice(0, 3))}`).toBe(true)
        }
      } else {
        const parsed = schema.safeParse(body)
        expect(parsed.success, `${r.path} ${parsed.success ? '' : JSON.stringify(parsed.error.issues.slice(0, 3))}`).toBe(true)
      }
    }
  })
})

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

function figuresAddUp(name: string, w: ReviewWorld) {
  describe(name, () => {
    it('owed is not due plus the late buckets, and billed is collected plus owed', () => {
      const a = aged(w.invoices, w.today)
      expect(a.owed).toBe(a.notDue + a.d1_30 + a.d31_60 + a.d60plus)
      const t = invoiceTotals(w)
      expect(t.owed).toBe(a.owed)
      expect(t.billed).toBe(t.collected + t.owed)
      expect(t.byMonth.reduce((n, m) => n + m.owed, 0)).toBe(t.owed)
      expect(t.byStatus.reduce((n, s) => n + s.count, 0)).toBe(w.invoices.length)
    })

    it('dashboard totals equal the sum of the invoice rows', () => {
      const d = dashboardSummary(w)
      const live = w.invoices.filter(isLive)
      expect(d.totalInvoiced).toBe(sum(live.map((i) => i.grandTotal)))
      expect(d.outstanding).toBe(sum(live.map((i) => i.amountDue)))
      expect(d.agingReport.reduce((n, b) => n + b.amount, 0)).toBe(d.outstanding)
    })

    it('every invoice row adds up and no family is billed twice for a fee in a month', () => {
      const seen = new Set<string>()
      for (const i of w.invoices.filter(isLive)) {
        expect(sum(i.lineItems.map((l) => l.total)), i.invoiceNumber).toBe(i.grandTotal)
        expect(i.grandTotal - i.amountPaid, i.invoiceNumber).toBe(i.amountDue)
        for (const l of i.lineItems) {
          const key = `${i.studentId}|${l.feeStructureId}|${i.billingPeriod}`
          if (!l.feeStructureId) continue
          expect(seen.has(key), key).toBe(false)
          seen.add(key)
        }
      }
    })

    it('receipt numbers are unique and payments agree with invoices and accounts', () => {
      const numbers = w.payments.map((p) => p.receiptNumber)
      expect(new Set(numbers).size).toBe(numbers.length)
      for (const acct of w.accounts) {
        const owed = sum(w.invoices.filter((i) => i.studentId === acct.studentId && isLive(i)).map((i) => i.amountDue))
        const credit = sum(w.creditNotes.filter((c) => c.studentId === acct.studentId && !c.proposedDate && (c.status === 'active' || c.status === 'applied')).map((c) => c.amount))
        expect(acct.balance, acct.studentName).toBe(owed + (acct.openingBalanceRemaining ?? 0) - credit)
      }
    })
  })
}

figuresAddUp('small school', reviewWorld())
figuresAddUp('small school, Aarav paid', reviewWorldAaravPaid())
figuresAddUp('big school', reviewWorldBig())
figuresAddUp('paid up', paidUp(reviewWorld()))
figuresAddUp('quiet day', quietDay(reviewWorld()))
figuresAddUp('refunded receipt', reversePayment(reviewWorldAaravPaid(), 'R-1189', 'refunded'))
figuresAddUp('voided invoice', voidInvoice(reviewWorld(), 'INV-2083-0533'))
figuresAddUp('family paid', familyPaid(reviewWorld(), focus.aarav.familyId))

describe('the review figures', () => {
  const w = reviewWorld()
  it('hits the design review totals', () => {
    const t = invoiceTotals(w)
    expect(t.collected).toBe(2_618_300)
    expect(t.owed).toBe(1_224_200)
    expect(t.billed).toBe(3_842_500)
    expect(w.students.length).toBe(272)
    expect(w.invoices.filter(isLive).length + w.invoices.filter((i) => i.status === 'draft').length).toBeGreaterThan(1000)
  })

  it('is Wednesday 1 Poush 2083, derived and not typed', () => {
    expect(REVIEW_TODAY).toBe(bsAd(9, 1))
    expect(new Date(`${REVIEW_TODAY}T00:00:00Z`).getUTCDay()).toBe(3)
  })

  it('the big school has 2,412 students', () => {
    expect(reviewWorldBig().students.length).toBe(2412)
  })

  it('a family with a late bill owes more than the Sharma bills alone', () => {
    const sharma = w.accounts.filter((a) => a.familyId === focus.aarav.familyId)
    expect(sum(sharma.map((a) => a.balance))).toBe(8640)
  })
})

describe('fixture files stay deterministic', () => {
  it.each(['test-utils/fixtures/finance-review.ts', 'test-utils/scenarios/finance.ts', 'test-utils/scenarios/index.ts'])('%s has no clock or random', (file) => {
    const src = readFileSync(resolve(root, file), 'utf8')
    expect(src).not.toMatch(/Date\.now|Math\.random|new Date\(\)/)
  })
})
