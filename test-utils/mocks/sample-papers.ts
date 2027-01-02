/**
 * Page 1 of the sample school's invoice and receipt, as the two PDF addresses
 * answer it (test-utils/fixtures/sample-school/papers/README.md).
 *
 * Test only: never import this from application code.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { http, HttpResponse, type HttpHandler } from 'msw'
import { SAMPLE } from '../fixtures/sample-school'
import { DRAWN_INVOICE } from '../fixtures/sample-school/money'
import { DRAWN_RECEIPTS, PAID_RECEIPT } from '../fixtures/sample-school/receipts'

const PAPERS = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/sample-school/papers')

/** Nothing unless the request asks for a PDF, as the server's gateway needs. */
function paper(name: string, request: Request) {
  if (!request.headers.get('accept')?.includes('application/pdf')) return undefined
  return new HttpResponse(new Uint8Array(readFileSync(join(PAPERS, `${name}.pdf`))), { headers: { 'content-type': 'application/pdf' } })
}

/** `as` is the state the drawn bill is in. */
export const invoicePaper = (as?: 'paid' | 'voided'): HttpHandler =>
  http.get('/api/finance/schools/:schoolId/invoices/:invoiceId/pdf', ({ params, request }) =>
    params.schoolId === SAMPLE.school.id && params.invoiceId === DRAWN_INVOICE.id
      ? paper(`invoice-${DRAWN_INVOICE.invoiceNumber}${as ? `-${as}` : ''}`, request)
      : undefined,
  )

/** `as` is the state Amelia's payment is in; Blake's has only the one paper. */
export const receiptPaper = (as?: 'refunded' | 'voided'): HttpHandler =>
  http.get('/api/finance/payments/:paymentId/receipt/pdf', ({ params, request }) => {
    const drawn = DRAWN_RECEIPTS.find((r) => r.payment.id === params.paymentId)
    if (!drawn || new URL(request.url).searchParams.get('schoolId') !== SAMPLE.school.id) return undefined
    return paper(`receipt-${drawn.receipt.receiptNumber}${as && drawn === PAID_RECEIPT ? `-${as}` : ''}`, request)
  })
