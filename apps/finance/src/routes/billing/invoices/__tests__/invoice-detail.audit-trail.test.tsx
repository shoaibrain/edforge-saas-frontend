/**
 * FIN-4.9: the invoice page renders the audit trail card for this invoice,
 * through the real InvoiceDetailAside.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import type * as InvoiceDetail from '../../../../components/billing/invoice-detail'

const h = vi.hoisted(() => ({
  payments: [] as unknown,
  auditCalls: [] as unknown[][],
  offline: false,
  voidRequest: { waiting: undefined as undefined | { id: string; reason: string; amount: number; requestedAt: string }, deciding: false, mine: false, asks: false, asker: 'Kevin Doyle', principal: 'Margaret Whitfield', ask: { mutateAsync: vi.fn(), isPending: false }, approve: { mutateAsync: vi.fn(() => Promise.resolve()), isPending: false }, decline: { mutateAsync: vi.fn(), isPending: false }, withdraw: { mutateAsync: vi.fn(), isPending: false } },
  accounts: [] as { balance: number; payerContact?: { name: string; phone: string; source: 'contact' } }[],
  reach: 'allowed',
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
  useVoidRequest: () => h.voidRequest,
}))
vi.mock('../../../../lib/share-receipt', () => ({ useShareInvoice: () => ({ mutate: vi.fn() }) }))
vi.mock('../../../../lib/useKeptInvoicePdf', () => ({ useKeptInvoicePdf: () => ({ data: undefined, isError: false, keep: vi.fn() }) }))
vi.mock('@edforge/finance-services', () => ({
  useInvoice: () =>
    h.offline
      ? { data: undefined, isLoading: false, isPending: true, fetchStatus: 'paused', error: null, refetch: vi.fn() }
      : { data: h.invoice, isLoading: false, isPending: false, error: null, refetch: vi.fn() },
  useInvoicePayments: () => ({ data: h.payments }),
  useIssueInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useFinanceSwitches: () => ({ data: undefined }),
  useCancelInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useAdjustInvoiceCharge: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useApplyCreditNote: () => ({ mutateAsync: vi.fn(), isPending: false }),
  usePaperDelivery: () => ({ data: undefined }),
  usePdfErrorToast: () => () => {},
  downloadInvoicePdf: vi.fn(),
  useStudentAccountsInfinite: () => ({ items: h.accounts }),
  useChildReach: () => () => h.reach,
  useDownloadInvoicePdf: () => ({ mutate: vi.fn() }),
  useLedgerAudit: (...args: unknown[]) => {
    h.auditCalls.push(args)
    return { items: [], isLoading: false, isFetchingNextPage: false, hasMore: false, loadMore: vi.fn(), error: null, errorStatus: undefined, loadMoreFailed: false, refetch: vi.fn() }
  },
  useUserDisplayNames: () => ({}),
  useUserDisplayNamesState: () => ({ names: {}, loading: false }),
  useStudentNames: () => ({ names: {}, loading: false }),
  auditShares: () => [],
}))
vi.mock('@edforge/abac', () => ({ usePermission: () => true, useIsConcessionApprover: () => false, usePersonas: () => ['admin'] }))
vi.mock('../../../../components/billing/invoice-detail', async (importOriginal) => {
  const actual = await importOriginal<typeof InvoiceDetail>()
  const Stub = () => null
  return {
    ...actual,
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
  h.auditCalls = []
})

describe('InvoiceDetailPage audit trail (FIN-4.9)', () => {
  it('opens the audit trail card for this invoice from More', () => {
    render(<InvoiceDetailPage />)
    expect(screen.queryByRole('region', { name: 'auditTrail.title' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'invoicePage.more' }))
    fireEvent.click(screen.getByText('invoicePage.auditTrail'))
    expect(screen.getByRole('region', { name: 'auditTrail.title' })).toBeTruthy()
    expect(h.auditCalls.at(-1)).toEqual(['school-1', 'INVOICE', 'inv-7'])
  })
})

describe('line tax on the drawn invoice', () => {
  it('names the tax on a taxed line', () => {
    h.invoice.lineItems = [{ id: 'l1', description: 'Tuition', amount: 100, quantity: 1, taxAmount: 13, total: 113 }] as never[]
    render(<InvoiceDetailPage />)
    expect(screen.getByText('invoicePage.taxed')).toBeTruthy()
    h.invoice.lineItems = []
  })
})

describe('what happened', () => {
  it('reads oldest first when the payment is dated by day only', () => {
    const before = h.invoice
    h.invoice = { ...before, status: 'issued', statusHistory: [{ from: 'draft', to: 'issued', changedAt: '2026-12-26T09:00:00Z', changedBy: 'u1' }] } as never
    h.payments = [{ id: 'p1', status: 'cancelled', amount: 500, gateway: 'cash', receiptNumber: 'RCP-1', paidAt: '2026-12-26', createdAt: '2026-12-26T10:00:00Z', metadata: { voidedAt: '2026-12-26T11:00:00Z' }, refunds: [] }]
    const { container } = render(<InvoiceDetailPage />)
    const text = container.textContent ?? ''
    const at = (title: string) => text.indexOf(title)
    expect(at('invoicePage.issued')).toBeGreaterThan(-1)
    expect(at('invoicePage.issued')).toBeLessThan(at('invoiceDetail.timeline.payment'))
    expect(at('invoiceDetail.timeline.payment')).toBeLessThan(at('invoiceDetail.timeline.voided'))
    h.invoice = before
    h.payments = []
  })
})

describe('offline, before the invoice was ever read', () => {
  it('says it could not load, with a retry', () => {
    h.offline = true
    render(<InvoiceDetailPage />)
    expect(screen.getByText('error.failedToLoad')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'actions.retry' })).toBeTruthy()
    h.offline = false
  })
})

describe('the student row', () => {
  it("speaks of the whole account, and says nothing while it is unread", () => {
    render(<InvoiceDetailPage />)
    expect(screen.queryByText(/invoicePage\.(owes|paidUp)/)).toBeNull()
    cleanup()
    h.accounts = [{ balance: 900 }]
    render(<InvoiceDetailPage />)
    expect(screen.getByText(/invoicePage\.owes/)).toBeTruthy()
    h.accounts = []
  })
})

describe('who to call', () => {
  it.each([
    ['allowed', 1, null],
    ['restricted', 0, /accountsList\.contact\.restricted/],
    ['unchecked', 0, /accountsList\.contact\.askOffice/],
    ['unknown', 0, null],
  ] as const)("when the family check says %s, offers %i number", (reach, numbers, word) => {
    h.reach = reach
    h.accounts = [{ balance: 900, payerContact: { name: 'Sita', phone: '+977 980-000', source: 'contact' } }]
    const { container } = render(<InvoiceDetailPage />)
    expect(container.querySelectorAll('a[href^="tel:"]')).toHaveLength(numbers)
    expect(container.textContent?.includes('+977 980-000')).toBe(numbers === 1)
    if (word) expect(screen.getByText(word)).toBeTruthy()
    h.accounts = []
    h.reach = 'allowed'
  })
})

describe('no internet, with the invoice already read', () => {
  it('turns the money and reminder buttons off and keeps the figures', () => {
    const net = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    render(<InvoiceDetailPage />)
    const money = screen.getAllByRole('button', { name: /invoicePage\.(take|remind|print)/ })
    expect(money.length).toBeGreaterThan(0)
    for (const button of money) expect(button).toBeDisabled()
    expect(screen.getByText(/invoicePage\.offlineDetail/)).toBeTruthy()
    net.mockRestore()
  })
})

describe('a void that waits for the principal', () => {
  const waiting = { id: 'r1', reason: 'Billed at the wrong grade', amount: 3500, requestedAt: '2027-02-10T17:20:00Z' }
  it('shows the request, and lets only the principal decide it', () => {
    h.voidRequest.waiting = waiting
    render(<InvoiceDetailPage />)
    expect(screen.getByText('invoicePage.voidWhat')).toBeTruthy()
    expect(screen.getByText('invoicePage.voidAsked')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /invoicePage\.approveVoid/ })).toBeNull()
    cleanup()
    h.voidRequest.deciding = true
    render(<InvoiceDetailPage />)
    fireEvent.click(screen.getByRole('button', { name: /invoicePage\.approveVoid/ }))
    expect(h.voidRequest.approve.mutateAsync).toHaveBeenCalledWith({ requestId: 'r1' })
    h.voidRequest.waiting = undefined
    h.voidRequest.deciding = false
  })
})
