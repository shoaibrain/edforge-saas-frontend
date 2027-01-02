/**
 * FIN-2.23 review fix: on the invoice page, cancelling a part-paid invoice is
 * refused with the payments it holds; while those payments are still loading
 * the dialog says so instead of linking to the page it is already on.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import type * as InvoiceDetail from '../../../../components/billing/invoice-detail'

const h = vi.hoisted(() => ({
  asks: false,
  principals: false,
  checking: false,
  personas: ['accountant'] as string[],
  payments: undefined as unknown,
  invoice: {
    id: 'inv-7',
    invoiceNumber: 'INV-2082-0007',
    studentId: 'stu-1',
    studentName: 'Aarav Sharma',
    status: 'overdue',
    grandTotal: 5000,
    amountPaid: 1500,
    amountDue: 3500,
    lineItems: [],
    currency: 'NPR',
  },
}))

vi.mock('../../../../components/billing/invoice-page/useVoidRequest', () => ({
  useVoidRequest: () => ({ waiting: undefined, deciding: false, mine: false, asks: h.asks, principals: h.principals, checking: h.checking, ask: { mutateAsync: vi.fn(), isPending: false } }),
}))
vi.mock('../../../../lib/share-receipt', () => ({ useShareInvoice: () => ({ mutate: vi.fn() }) }))
vi.mock('@edforge/finance-services', () => ({
  useFinanceSwitches: () => ({ data: undefined }),
  useInvoice: () => ({ data: h.invoice, isLoading: false, isPending: false, error: null, refetch: vi.fn() }),
  useInvoicePayments: () => ({ data: h.payments }),
  useIssueInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useAdjustInvoiceCharge: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useApplyCreditNote: () => ({ mutateAsync: vi.fn(), isPending: false }),
  usePaperDelivery: () => ({ data: undefined }),
  usePdfErrorToast: () => () => {},
  downloadInvoicePdf: vi.fn(),
  useStudentAccountsInfinite: () => ({ items: [] }),
  useDownloadInvoicePdf: () => ({ mutate: vi.fn() }),
  useUserDisplayNames: () => ({}),
}))
vi.mock('../../../../components/billing/audit/AuditTrailCard', () => ({ AuditTrailCard: () => null }))
vi.mock('../../../../components/billing/invoice-page/InvoiceRecord', () => ({
  InvoiceRecord: ({ jobs }: { jobs: Array<{ danger?: boolean; onClick: () => void }> }) => (
    jobs.some((job) => job.danger) && <button type="button" onClick={jobs.find((job) => job.danger)?.onClick}>open cancel</button>
  ),
}))
vi.mock('@edforge/abac', () => ({ usePermission: () => true, useIsConcessionApprover: () => false, usePersonas: () => h.personas }))
vi.mock('../../../../components/billing/invoice-detail', async (importOriginal) => {
  const actual = await importOriginal<typeof InvoiceDetail>()
  const Stub = () => null
  return {
    ...actual,
    InvoiceDetailAside: Stub,
    InvoiceBroughtForwardCard: Stub,
    InvoiceLineItemsCard: Stub,
    InvoiceProvenanceCard: Stub,
    InvoicePaymentsCard: Stub,
    InvoiceStateBanner: Stub,
    InvoiceSummaryBand: Stub,
    RecordPaymentDrawer: Stub,
    InvoiceDetailHeader: ({ onCancel }: { onCancel: () => void }) => <button onClick={onCancel}>open cancel</button>,
  }
})
vi.mock('../../../../components/billing/generate-invoice', () => ({ GeneratedBanner: () => null }))
vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({ invoiceId: 'inv-7' }),
  useSearch: () => ({}),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))

import InvoiceDetailPage from '../$invoiceId'

afterEach(() => {
  cleanup()
  h.payments = undefined
  h.asks = false
  h.principals = false
  h.checking = false
  h.personas = ['accountant']
})

function openCancel() {
  render(<InvoiceDetailPage />)
  fireEvent.click(screen.getByText('open cancel'))
  return screen.getByRole('dialog')
}

describe('InvoiceDetailPage cancel guard', () => {
  it('the principal has Cancel, though they never ask', () => {
    h.personas = ['principal']
    h.principals = true
    h.payments = []
    expect(openCancel()).toBeTruthy()
  })

  it('no cancel job until it is known whether it is a request', () => {
    h.personas = ['accountant']
    h.checking = true
    render(<InvoiceDetailPage />)
    expect(screen.queryByText('open cancel')).toBeNull()
  })

  it('an overdue bill: the office can still ask the principal to void it', () => {
    h.asks = true
    h.payments = []
    const paid = h.invoice.amountPaid
    h.invoice.amountPaid = 0
    const dialog = openCancel()
    expect(dialog.textContent).not.toContain('financeErrors.approverRequiredFor.cancel_overdue')
    fireEvent.change(dialog.querySelector('textarea')!, { target: { value: 'Billed twice' } })
    expect(screen.getByRole('button', { name: 'invoicePage.askVoidConfirm' })).not.toBeDisabled()
    h.invoice.amountPaid = paid
  })
  it('a part-paid invoice: the dialog names its payments, has no reason field, and Cancel is disabled', () => {
    h.payments = [
      { id: 'pay-1', invoiceId: 'inv-7', amount: 1500, status: 'partially_refunded', receiptNumber: 'RCT-0001', refunds: [{ amount: 500, status: 'completed' }] },
    ]
    const dialog = openCancel()

    const alert = within(dialog).getByRole('alert')
    expect(within(alert).getByText('RCT-0001')).toBeTruthy()
    // 1,500 applied, 500 refunded: 1,000 still held by this payment.
    expect(within(alert).getByText(/1,?000/)).toBeTruthy()
    expect(within(dialog).queryByRole('textbox')).toBeNull()
    expect((within(dialog).getByRole('button', { name: 'invoices.cancelInvoice' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('while the payments load, it says so and does not link to this page', () => {
    const dialog = openCancel()
    const alert = within(dialog).getByRole('alert')
    expect(within(alert).getByText('invoices.cancelHeldPaymentsLoading')).toBeTruthy()
    expect(alert.querySelector('a')).toBeNull()
  })
})
