import { describe, expect, it } from 'vitest'
import { getResponse } from 'msw'
import { SAMPLE } from '../fixtures/sample-school'
import { DRAWN_INVOICE } from '../fixtures/sample-school/money'
import { PAID_RECEIPT, WAITING_RECEIPT } from '../fixtures/sample-school/receipts'
import { sampleSchoolHandlers } from './sample-school'
import { sampleScenarios } from './sample-school-scenarios'

const ORIGIN = 'http://localhost'
const school = SAMPLE.school.id
const receiptUrl = (id: string) => `/api/finance/payments/${id}/receipt/pdf?schoolId=${school}`
const invoiceUrl = `/api/finance/schools/${school}/invoices/${DRAWN_INVOICE.id}/pdf`

async function ask(path: string, state?: string, accept = 'application/pdf') {
  const own = state ? sampleScenarios[state]! : []
  const res = await getResponse([...own, ...sampleSchoolHandlers({ persona: 'admin' })], new Request(ORIGIN + path, { headers: { accept } }), { baseUrl: ORIGIN })
  if (res?.headers.get('content-type') !== 'application/pdf') return undefined
  return new TextDecoder('latin1').decode(await res.arrayBuffer())
}

describe('the sample school’s papers', () => {
  it.each([
    [receiptUrl(PAID_RECEIPT.payment.id), undefined, 'Receipt R-1131'],
    [receiptUrl(WAITING_RECEIPT.payment.id), undefined, 'Receipt R-1180'],
    [receiptUrl(PAID_RECEIPT.payment.id), 'finance-payments-receipt:voided', 'Receipt R-1131'],
    [invoiceUrl, undefined, 'Invoice INV-2026-0412'],
    [invoiceUrl, 'finance-billing-invoice:paid', 'Invoice INV-2026-0412'],
  ])('answers %s with a PDF (%s)', async (path, state, title) => {
    const pdf = await ask(path, state)
    expect(pdf?.startsWith('%PDF-')).toBe(true)
    expect(pdf).toContain(title)
  })

  it('answers each state with its own file', async () => {
    const files = await Promise.all([ask(invoiceUrl), ask(invoiceUrl, 'finance-billing-invoice:paid'), ask(invoiceUrl, 'finance-billing-invoice:voided')])
    expect(new Set(files).size).toBe(3)
    const receipt = receiptUrl(PAID_RECEIPT.payment.id)
    const receipts = await Promise.all([ask(receipt), ask(receipt, 'finance-payments-receipt:refunded'), ask(receipt, 'finance-payments-receipt:voided')])
    expect(new Set(receipts).size).toBe(3)
  })

  it('gives no PDF to a request that does not ask for one', async () => {
    expect(await ask(invoiceUrl, undefined, 'application/json')).toBeUndefined()
  })
})
