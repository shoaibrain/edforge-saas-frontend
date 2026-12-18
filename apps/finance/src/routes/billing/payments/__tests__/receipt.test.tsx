/**
 * The receipt page reads the receipt and the payment record. The payment
 * says what the money was applied to, which is what lets every invoice on
 * the page link to it — the receipt alone carries only an invoice number.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import type { Payment, Receipt } from '@edforge/types'

const h = vi.hoisted(() => ({
  receipt: undefined as unknown,
  payment: undefined as unknown,
  invoices: {} as Record<string, unknown>,
  search: {} as { invoiceId?: string; recorded?: boolean },
  navigate: vi.fn(),
  receiptError: null as unknown,
  voidMutate: vi.fn(),
  auditCalls: [] as unknown[][],
}))

// Void and refund need the delete-billing permission; these specs are about
// the receipt itself, so the reader holds it.
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))

vi.mock('@edforge/finance-services', () => ({
  usePaymentReceipt: () => ({
    data: h.receipt,
    isLoading: false,
    isPending: false,
    error: h.receiptError,
    refetch: vi.fn(),
  }),
  usePayment: () => ({ data: h.payment, isLoading: false }),
  useInvoice: (_school: string, invoiceId: string) => ({ data: invoiceId ? h.invoices[invoiceId] : undefined }),
  useDownloadReceiptPdf: () => ({ mutate: vi.fn(), isPending: false }),
  useVoidPayment: () => ({ mutateAsync: h.voidMutate, isPending: false }),
  useLedgerAudit: (...args: unknown[]) => (h.auditCalls.push(args), {
    items: [],
    isLoading: false,
    isFetchingNextPage: false,
    hasMore: false,
    loadMore: vi.fn(),
    error: null,
    errorStatus: undefined,
    loadMoreFailed: false,
    refetch: vi.fn(),
  }),
  useUserDisplayNames: () => ({}),
  useUserDisplayNamesState: () => ({ names: {}, loading: false }),
  useStudentNames: () => ({ names: {}, loading: false }),
  auditShares: () => [],
}))

vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }),
}))

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({
    currency: 'NPR',
    timezone: 'Asia/Kathmandu',
    dateFormat: 'MM/DD/YYYY',
    timeFormat: '12h',
    calendarSystem: 'bikram_sambat',
    enableDualDateDisplay: true,
    numberFormat: 'south_asian',
    locale: 'en-US',
    weekStartsOn: 'sunday',
  }),
  useFinanceSettingsReady: () => true,
}))

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ paymentId: 'pay-585' }),
  useSearch: () => h.search,
  useNavigate: () => h.navigate,
  Link: ({ children, to, params, className }: any) => (
    <a
      className={className}
      href={String(to)
        .replace('$paymentId', params?.paymentId ?? '')
        .replace('$invoiceId', params?.invoiceId ?? '')}
    >
      {children}
    </a>
  ),
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))

import { toast } from 'sonner'
import FinanceReceiptPage from '../receipt'

/** The receipt exactly as the API returned it for RCP-420-2606-0005. */
const SAMPLE_RECEIPT: Receipt = {
  receiptNumber: 'RCP-420-2606-0005',
  paymentId: 'ecdfea5c-6e96-468d-b354-9fc920f32699',
  invoiceNumber: 'INV-420-2605-0585',
  transactionId: 'ecdfea5c-6e96-468d-b354-9fc920f32699',
  studentName: 'Aastha Uraw',
  studentId: '80095d95-3ecf-44c7-bddb-2d9f1876357a',
  studentNumber: 'DPPSW-2026-00092',
  emisStudentId: '8888888888000877',
  schoolName: 'Scoggins Middle School',
  paidDate: '2026-06-11',
  amount: 8900,
  currency: 'NPR',
  gateway: 'cash',
  gatewayDisplayName: 'Cash',
  lineItems: [
    { description: 'Grade 1 Annual School Fee', amount: 3000, taxAmount: 0, total: 3000 },
    { description: 'Transportation Fee Route 1', amount: 900, taxAmount: 0, total: 900 },
    { description: 'Elementary School Uniform', amount: 5000, taxAmount: 0, total: 5000 },
  ],
  subtotal: 8900,
  taxTotal: 0,
  discountTotal: 0,
  grandTotal: 8900,
  taxBreakdown: { taxableAmount: 8900, taxAmount: 0 },
  paidBy: 'Shoaib Rain',
}

const payment = (overrides: Partial<Payment>): Payment =>
  ({
    id: 'ecdfea5c-6e96-468d-b354-9fc920f32699',
    invoiceId: 'inv-585',
    status: 'completed',
    amount: 8900,
    gateway: 'cash',
    ...overrides,
  }) as Payment

const hrefs = () => Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href'))

beforeEach(() => {
  h.receipt = SAMPLE_RECEIPT
  h.payment = payment({})
  h.invoices = {
    'inv-585': { id: 'inv-585', invoiceNumber: 'INV-420-2605-0585', amountDue: 0, status: 'paid', studentName: 'Aastha Uraw' },
  }
  h.search = {}
  h.auditCalls = []
  h.navigate.mockReset()
  h.receiptError = null
  h.voidMutate.mockReset().mockResolvedValue({})
})
afterEach(cleanup)

describe('a one-invoice receipt', () => {
  it('links to the invoice it paid, from the payment record', () => {
    render(<FinanceReceiptPage />)
    expect(hrefs().filter((href) => href === '/invoices/inv-585').length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('INV-420-2605-0585').length).toBeGreaterThan(0)
  })

  it('shows the payment audit trail (FIN-4.9)', () => {
    render(<FinanceReceiptPage />)
    expect(screen.getByRole('region', { name: 'auditTrail.title' })).toBeTruthy()
    expect(h.auditCalls.at(-1)?.slice(1, 3)).toEqual(['PAYMENT', (h.payment as Payment).id])
  })

  it('has no Print button: the PDF is the printable copy', () => {
    render(<FinanceReceiptPage />)
    expect(screen.queryByRole('button', { name: /print/i })).toBeNull()
    expect(screen.getByRole('button', { name: 'pdf.downloadReceipt' })).toBeTruthy()
  })

  it('shows the day it was paid, BS first and then AD', () => {
    render(<FinanceReceiptPage />)
    expect(screen.getByText('BS 2083/02/28 (06/11/2026)')).toBeTruthy()
  })

  it('lists the invoice line items, this payment, and the amount in words', () => {
    render(<FinanceReceiptPage />)
    expect(screen.getByText('Grade 1 Annual School Fee')).toBeTruthy()
    expect(screen.getByText('Elementary School Uniform')).toBeTruthy()
    expect(screen.getByText('receiptDetail.covers.thisPayment')).toBeTruthy()
    expect(screen.getByText('Eight Thousand Nine Hundred Rupees Only')).toBeTruthy()
  })

  it('hides the transaction id when it is only the payment id', () => {
    render(<FinanceReceiptPage />)
    expect(screen.queryByText('receiptDetail.aside.reference')).toBeNull()
  })

  it('shows a gateway reference of its own', () => {
    h.receipt = { ...SAMPLE_RECEIPT, gateway: 'bank_transfer', transactionId: 'NIBL-77120' }
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptDetail.aside.reference')).toBeTruthy()
    expect(screen.getByText('NIBL-77120')).toBeTruthy()
  })

  it('still renders, without links, when the payment record cannot be read', () => {
    h.payment = undefined
    render(<FinanceReceiptPage />)
    expect(screen.getByText('Grade 1 Annual School Fee')).toBeTruthy()
    expect(hrefs().some((href) => href?.startsWith('/invoices/'))).toBe(false)
  })
})

describe('a payment spread over invoices and a previous balance, without targets', () => {
  beforeEach(() => {
    h.receipt = {
      ...SAMPLE_RECEIPT,
      invoiceNumber: '2 invoices',
      amount: 12000,
      grandTotal: 12000,
      subtotal: 12000,
      lineItems: [
        { description: 'Invoice INV-A — Asha Thakur', amount: 4100, taxAmount: 0, total: 4100 },
        { description: 'Invoice INV-B — Bikash Thakur', amount: 2500, taxAmount: 0, total: 2500 },
        { description: 'Previous balance — Asha Thakur', amount: 5400, taxAmount: 0, total: 5400 },
      ],
    }
    h.payment = payment({
      invoiceId: null,
      amount: 12000,
      applications: [
        { targetType: 'invoice', invoiceId: 'inv-a', amount: 4100 },
        { targetType: 'invoice', invoiceId: 'inv-b', amount: 2500 },
        { targetType: 'opening_balance', studentId: 'stu-a', amount: 5400 },
      ],
    })
    h.invoices = {
      'inv-a': { id: 'inv-a', invoiceNumber: 'INV-A', amountDue: 0, status: 'paid', studentName: 'Asha Thakur' },
      'inv-b': { id: 'inv-b', invoiceNumber: 'INV-B', amountDue: 900, status: 'partially_paid', studentName: 'Bikash Thakur' },
    }
  })

  it('lists each share, linking every invoice', () => {
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptDetail.shares.title')).toBeTruthy()
    expect(hrefs()).toContain('/invoices/inv-a')
    expect(hrefs()).toContain('/invoices/inv-b')
    expect(screen.getByText('recordPayment.allocation.previousBalance')).toBeTruthy()
    expect(screen.queryByText('Previous balance — Asha Thakur')).toBeNull()
  })

  it('does not show the invoice line-items card', () => {
    render(<FinanceReceiptPage />)
    expect(screen.queryByText('receiptDetail.covers.title')).toBeNull()
  })
})

describe('arriving at the receipt', () => {
  it('straight after recording, says so and offers to record another', () => {
    h.search = { recorded: true }
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptDetail.recorded.title')).toBeTruthy()
    expect(hrefs()).toContain('/payments/record')

    fireEvent.click(screen.getByRole('button', { name: 'receiptDetail.recorded.dismiss' }))
    expect(h.navigate).toHaveBeenCalledWith({
      to: '/payments/$paymentId/receipt',
      params: { paymentId: 'pay-585' },
      search: { invoiceId: undefined },
      replace: true,
    })
  })

  it('from an invoice, the back link returns to it', () => {
    h.search = { invoiceId: 'inv-585' }
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptDetail.backToInvoice').closest('a')?.getAttribute('href')).toBe('/invoices/inv-585')
  })

  it('otherwise, the back link returns to Payments', () => {
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptDetail.backToPayments').closest('a')?.getAttribute('href')).toBe('/payments')
  })
})

describe('actions', () => {
  it('copies a link without `recorded`, so whoever opens it is not told they just took the money', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    window.history.pushState({}, '', '/finance/payments/pay-585/receipt?recorded=true&invoiceId=inv-585')
    render(<FinanceReceiptPage />)

    fireEvent.click(screen.getByRole('button', { name: 'receiptDetail.copyLink' }))

    const copied = new URL(writeText.mock.calls[0][0] as string)
    expect(copied.searchParams.has('recorded')).toBe(false)
    expect(copied.searchParams.get('invoiceId')).toBe('inv-585')
    window.history.pushState({}, '', '/')
  })

  it('voids through the one void alert, with a reason, and stays on the page', async () => {
    render(<FinanceReceiptPage />)
    fireEvent.click(screen.getByRole('button', { name: 'receiptDetail.voidOrRefund' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'paymentsList.voidPayment' }))

    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('receiptDetail.phone.void.title')
    expect(dialog.textContent).toContain('receiptDetail.phone.void.body')
    expect(dialog.textContent).not.toContain('Unknown student')

    fireEvent.change(screen.getByPlaceholderText('receiptDetail.phone.void.reasonPlaceholder'), {
      target: { value: 'Recorded twice' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'receiptDetail.phone.void.confirm' }))

    await waitFor(() => expect(h.voidMutate).toHaveBeenCalledTimes(1))
    expect(h.voidMutate).toHaveBeenCalledWith({
      paymentId: 'ecdfea5c-6e96-468d-b354-9fc920f32699',
      data: { reason: 'Recorded twice' },
    })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('paymentsList.voidSuccess'))
    expect(h.navigate).not.toHaveBeenCalled()
  })
})

describe('a payment without a receipt', () => {
  const refused = { response: { status: 400 } }

  it('voided: says so, with the reason, instead of an error with a Retry that can never work', () => {
    h.receipt = undefined
    h.receiptError = refused
    h.payment = payment({
      status: 'cancelled',
      receiptNumber: 'RCP-420-2606-0005',
      paidAt: '2026-06-11',
      updatedAt: '2026-06-12T09:00:00Z',
      metadata: { voidReason: 'Recorded twice' },
      refunds: [],
    })
    render(<FinanceReceiptPage />)

    expect(screen.getByText('receiptDetail.state.voidedTitle')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'RCP-420-2606-0005' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'actions.retry' })).toBeNull()
    expect(hrefs()).toContain('/invoices/inv-585')
    // FIN-4.9: a voided payment still shows its audit trail.
    expect(screen.getByRole('region', { name: 'auditTrail.title' })).toBeTruthy()
    expect(h.auditCalls.at(-1)?.slice(1, 3)).toEqual(['PAYMENT', (h.payment as Payment).id])
  })

  it('part-refunded: shows what was refunded and what is still held', () => {
    h.receipt = undefined
    h.receiptError = refused
    h.payment = payment({
      status: 'partially_refunded',
      amount: 500,
      paidAt: '2026-06-11',
      updatedAt: '2026-06-12T09:00:00Z',
      metadata: {},
      refunds: [
        { id: 'rf-1', paymentId: 'p', amount: 200, reason: 'Uniform returned', status: 'completed', refundedAt: '2026-06-12', createdAt: '2026-06-12' },
      ],
    })
    render(<FinanceReceiptPage />)

    expect(screen.getByText('receiptDetail.state.partialTitle')).toBeTruthy()
    expect(screen.getByText('receiptDetail.state.refunds')).toBeTruthy()
    expect(screen.getByText('Uniform returned')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'auditTrail.title' })).toBeTruthy()
  })

  it('still shows the error when the payment itself cannot be read', () => {
    h.receipt = undefined
    h.receiptError = { response: { status: 404 } }
    h.payment = undefined
    render(<FinanceReceiptPage />)
    expect(screen.getByText('error.receiptNotFound')).toBeTruthy()
  })
})

describe('a voided or refunded payment keeps its receipt (Sprint 11 Phase 2)', () => {
  it('voided: the receipt, under a banner with the void reason; no Void action', () => {
    h.receipt = { ...SAMPLE_RECEIPT, status: 'cancelled', voidedAt: '2026-06-12T09:00:00Z', voidReason: 'Recorded twice' }
    h.payment = payment({ status: 'cancelled', receiptNumber: 'RCP-420-2606-0005', updatedAt: '2026-06-12T09:00:00Z', metadata: {}, refunds: [] })
    render(<FinanceReceiptPage />)

    expect(within(screen.getByTestId('payment-state-banner')).getByText('receiptDetail.state.voidedTitle')).toBeTruthy()
    // The receipt itself: its line items and the PDF download.
    expect(screen.getByText('Grade 1 Annual School Fee')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'pdf.downloadReceipt' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /void/i })).toBeNull()
    expect(screen.queryByText('receiptDetail.state.receiptUnavailable')).toBeNull()
  })

  it('part-refunded: the receipt, the banner and the refunds', () => {
    h.receipt = { ...SAMPLE_RECEIPT, status: 'partially_refunded', refundedAmount: 200 }
    h.payment = payment({
      status: 'partially_refunded',
      receiptNumber: 'RCP-420-2606-0005',
      updatedAt: '2026-06-12T09:00:00Z',
      metadata: {},
      refunds: [
        { id: 'rf-1', paymentId: 'p', amount: 200, reason: 'Uniform returned', status: 'completed', refundedAt: '2026-06-12', createdAt: '2026-06-12' },
      ],
    })
    render(<FinanceReceiptPage />)
    expect(within(screen.getByTestId('payment-state-banner')).getByText('receiptDetail.state.partialTitle')).toBeTruthy()
    expect(screen.getByText('Uniform returned')).toBeTruthy()
    expect(screen.getByText('Grade 1 Annual School Fee')).toBeTruthy()
  })

  it('refunded, receipt did not load: the payment record, saying why', () => {
    h.receipt = undefined
    h.receiptError = { response: { status: 500 } }
    h.payment = payment({ status: 'refunded', receiptNumber: 'RCP-1', paidAt: '2026-06-11', updatedAt: '2026-06-12', metadata: {}, refunds: [] })
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptDetail.state.receiptUnavailable')).toBeTruthy()
    expect(screen.getByText('receiptDetail.state.refundedTitle')).toBeTruthy()
  })

  it('pending: still the payment record, never a receipt', () => {
    h.payment = payment({ status: 'pending', paidAt: null, updatedAt: '2026-06-12', metadata: {}, refunds: [] })
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptDetail.state.otherTitle')).toBeTruthy()
    expect(screen.queryByText('Grade 1 Annual School Fee')).toBeNull()
  })
})

describe("from the payment's targets (Sprint 11 Phase 1)", () => {
  const asha = { studentId: 'stu-a', studentName: 'Asha Thakur' }
  const bikash = { studentId: 'stu-b', studentName: 'Bikash Thakur' }

  beforeEach(() => {
    h.invoices = {}
    h.receipt = {
      ...SAMPLE_RECEIPT,
      amount: 12000,
      lineItems: [
        { description: 'Share 1', amount: 4100, taxAmount: 0, total: 4100 },
        { description: 'Share 2', amount: 2500, taxAmount: 0, total: 2500 },
        { description: 'Share 3', amount: 5400, taxAmount: 0, total: 5400 },
      ],
    }
  })

  it('names every share from the targets, not the receipt lines', () => {
    h.payment = payment({
      invoiceId: null,
      amount: 12000,
      targets: [
        { kind: 'invoice', invoiceId: 'inv-a', invoiceNumber: 'INV-A', ...asha, amount: 4100 },
        { kind: 'invoice', invoiceId: 'inv-b', invoiceNumber: 'INV-B', ...bikash, amount: 2500 },
        { kind: 'previous_balance', ...asha, asOf: '2026-04-14', amount: 5400 },
      ],
    })
    render(<FinanceReceiptPage />)
    expect(hrefs()).toContain('/invoices/inv-a')
    expect(hrefs()).toContain('/invoices/inv-b')
    expect(screen.getByText('INV-A')).toBeTruthy()
    expect(screen.getByText('INV-B')).toBeTruthy()
    expect(screen.getAllByText('Asha Thakur').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Bikash Thakur')).toBeTruthy()
    expect(screen.getByText('paymentTargets.previousBalanceAsOf')).toBeTruthy()
    expect(screen.queryByText('Share 3')).toBeNull()
  })

  it('a mixed payment (top-level invoice plus a previous balance) is an allocation', () => {
    h.payment = payment({
      invoiceId: 'inv-a',
      amount: 6100,
      targets: [
        { kind: 'invoice', invoiceId: 'inv-a', invoiceNumber: 'INV-A', ...asha, amount: 4100 },
        { kind: 'previous_balance', ...asha, amount: 2000 },
      ],
    })
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptDetail.shares.title')).toBeTruthy()
    expect(screen.getByText('recordPayment.allocation.previousBalance')).toBeTruthy()
    expect(screen.queryByText('receiptDetail.covers.title')).toBeNull()
  })

  it('a single-invoice target shows the invoice line items', () => {
    h.receipt = SAMPLE_RECEIPT
    h.payment = payment({
      invoiceId: 'inv-585',
      targets: [{ kind: 'invoice', invoiceId: 'inv-585', invoiceNumber: 'INV-420-2605-0585', ...asha, amount: 8900 }],
    })
    render(<FinanceReceiptPage />)
    expect(screen.getByText('Grade 1 Annual School Fee')).toBeTruthy()
    expect(hrefs()).toContain('/invoices/inv-585')
  })

  it('a voided previous-balance payment names its student', () => {
    h.receipt = undefined
    h.receiptError = { response: { status: 400 } }
    h.payment = payment({
      status: 'cancelled',
      invoiceId: null,
      amount: 800,
      receiptNumber: 'RCP-9',
      paidAt: '2026-06-11',
      updatedAt: '2026-06-12T09:00:00Z',
      metadata: {},
      refunds: [],
      targets: [{ kind: 'previous_balance', ...bikash, amount: 800 }],
    })
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptDetail.state.voidedTitle')).toBeTruthy()
    expect(screen.getAllByText('Bikash Thakur').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('recordPayment.allocation.previousBalance')).toBeTruthy()
  })

  it('a refunded family payment names every student in its header', () => {
    h.receipt = undefined
    h.receiptError = { response: { status: 400 } }
    h.payment = payment({
      status: 'refunded',
      invoiceId: null,
      amount: 6600,
      receiptNumber: 'RCP-10',
      paidAt: '2026-06-11',
      updatedAt: '2026-06-12T09:00:00Z',
      metadata: {},
      refunds: [],
      targets: [
        { kind: 'invoice', invoiceId: 'inv-a', invoiceNumber: 'INV-A', ...asha, amount: 4100 },
        { kind: 'invoice', invoiceId: 'inv-b', invoiceNumber: 'INV-B', ...bikash, amount: 2500 },
      ],
    })
    render(<FinanceReceiptPage />)
    expect(screen.getByText('Asha Thakur, Bikash Thakur')).toBeTruthy()
    expect(screen.getByText('INV-A')).toBeTruthy()
    expect(screen.getByText('INV-B')).toBeTruthy()
  })
})

describe('on the receipt board (S8-11)', () => {
  it('leads with the receipt number, the date paid with its time, and the amount large', () => {
    h.payment = payment({ paidAt: '2026-06-11T04:46:00.000Z' })
    render(<FinanceReceiptPage />)
    const title = screen.getByRole('heading', { level: 1 })
    expect(title.textContent).toContain('receiptDetail.title')
    expect(title.textContent).toContain('BS 2083/02/28 (06/11/2026), 10:31')
    expect(screen.getByText('Eight Thousand Nine Hundred Rupees Only')).toBeTruthy()
  })

  it('keeps Void and Refund behind their own menu, beside Print or share', () => {
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptDetail.printOrShare')).toBeTruthy()
    expect(screen.queryByRole('menuitem')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'receiptDetail.voidOrRefund' }))
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'paymentsMonth.quick.refund',
      'paymentsList.voidPayment',
    ])
  })

  it('a voided payment has nothing to void or refund', () => {
    h.payment = payment({ status: 'cancelled' })
    render(<FinanceReceiptPage />)
    expect(screen.queryByRole('button', { name: 'receiptDetail.voidOrRefund' })).toBeNull()
  })

  it('names the child, the method, who received it, and the school with its PAN and address', () => {
    h.receipt = {
      ...SAMPLE_RECEIPT,
      schoolAddress: 'Lalitpur',
      taxBreakdown: { ...SAMPLE_RECEIPT.taxBreakdown, panNumber: '601234567' },
    }
    render(<FinanceReceiptPage />)
    const card = screen.getByRole('region', { name: 'receiptDetail.card.region' })
    expect(card.textContent).toContain('Aastha Uraw')
    expect(card.textContent).toContain('DPPSW-2026-00092')
    expect(card.textContent).toContain('receiptDetail.card.receivedBy')
    expect(card.textContent).toContain('Shoaib Rain')
    expect(screen.getByText('Scoggins Middle School')).toBeTruthy()
    expect(screen.getByText('receiptDetail.card.pan · Lalitpur')).toBeTruthy()
    expect(hrefs()).toContain('/accounts/$studentId')
  })

  it('shows what it paid against, with what the invoice still owes', () => {
    h.invoices['inv-585'] = { ...(h.invoices['inv-585'] as object), amountDue: 1200 }
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptDetail.covers.title')).toBeTruthy()
    expect(screen.getByText('receiptDetail.covers.owedToday')).toBeTruthy()
  })
})
