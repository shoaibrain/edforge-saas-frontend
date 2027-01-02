/**
 * FIN-AG.7: issuing a draft an active agreement now covers is refused with
 * 409 AGREEMENT_COVERS_DRAFT; a billing manager may issue anyway with a reason.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import type * as InvoiceDetail from '../../../../components/billing/invoice-detail'

const h = vi.hoisted(() => ({
  issue: vi.fn(),
  invoice: {
    id: 'inv-7',
    invoiceNumber: 'INV-2082-0007',
    studentId: 'stu-1',
    studentName: 'Aarav Sharma',
    status: 'draft',
    grandTotal: 5000,
    amountPaid: 0,
    amountDue: 5000,
    lineItems: [],
    currency: 'NPR',
  },
}))

vi.mock('../../../../components/billing/invoice-page/useVoidRequest', () => ({
  useVoidRequest: () => ({ waiting: undefined, deciding: false, mine: false, asks: false, ask: { mutateAsync: vi.fn(), isPending: false } }),
}))
vi.mock('../../../../lib/share-receipt', () => ({ useShareInvoice: () => ({ mutate: vi.fn() }) }))
vi.mock('@edforge/finance-services', () => ({
  useFinanceSwitches: () => ({ data: undefined }),
  useInvoice: () => ({ data: h.invoice, isLoading: false, isPending: false, error: null, refetch: vi.fn() }),
  useInvoicePayments: () => ({ data: [] }),
  useIssueInvoice: () => ({ mutateAsync: h.issue, isPending: false }),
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
vi.mock('@edforge/abac', () => ({ usePermission: () => true, useIsConcessionApprover: () => false, usePersonas: () => ['admin'] }))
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
    InvoiceDetailHeader: ({ onIssue }: { onIssue: () => void }) => <button onClick={onIssue}>issue</button>,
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
  h.issue.mockReset()
})

describe('Invoice detail — issuing a draft an agreement covers', () => {
  it('opens the override dialog and re-issues with overrideAgreement and the reason', async () => {
    h.issue
      .mockRejectedValueOnce({ response: { status: 409, data: { code: 'AGREEMENT_COVERS_DRAFT', agreementId: 'agr-1', invoiceId: 'inv-7' } } })
      .mockResolvedValueOnce({ id: 'inv-7' })
    render(<InvoiceDetailPage />)
    fireEvent.click(screen.getByText('issue'))
    expect(h.issue).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: 'invoices.issueConfirm.confirm' }))

    expect(await screen.findByText('agreement.coversDraftTitle')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('agreement.overrideReasonLabel'), { target: { value: 'Family asked for catalog fees' } })
    fireEvent.click(screen.getByRole('button', { name: 'agreement.issueAnyway' }))

    await waitFor(() =>
      expect(h.issue).toHaveBeenLastCalledWith({ invoiceId: 'inv-7', overrideAgreement: true, overrideReason: 'Family asked for catalog fees' }),
    )
    await waitFor(() => expect(screen.queryByText('agreement.coversDraftTitle')).toBeNull())
  })
})
