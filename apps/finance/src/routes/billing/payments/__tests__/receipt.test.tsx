/**
 * The receipt record (review screen "A receipt"): the amount at hero size,
 * From, What it paid (each bill a link), the paper beside it, and the
 * reversals under "Something wrong?" in danger words, by role: an accountant
 * asks, the principal or an admin refunds, a vice principal sees none.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Payment, Receipt } from '@edforge/types'
import en from '@edforge/i18n/locales/en/payments.json'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'

const h = vi.hoisted(() => ({
  receipt: undefined as unknown,
  payment: undefined as unknown,
  invoices: {} as Record<string, unknown>,
  search: {} as { invoiceId?: string; recorded?: boolean },
  navigate: vi.fn(),
  receiptError: null as unknown,
  voidMutate: vi.fn(),
  manage: true,
  approver: false,
  waiting: [] as unknown[],
}))

vi.mock('@edforge/abac', () => ({ usePermission: () => h.manage, useIsConcessionApprover: () => h.approver }))

vi.mock('@edforge/finance-services', () => ({
  usePaymentReceipt: () => ({ data: h.receipt, isLoading: false, isPending: false, error: h.receiptError, refetch: vi.fn() }),
  usePayment: () => ({ data: h.payment, isLoading: false, refetch: vi.fn() }),
  useInvoice: (_school: string, invoiceId: string) => ({ data: invoiceId ? h.invoices[invoiceId] : undefined }),
  useDownloadReceiptPdf: () => ({ mutate: vi.fn(), isPending: false }),
  useVoidPayment: () => ({ mutateAsync: h.voidMutate, isPending: false }),
  useWaitingRefundRequests: () => ({ data: h.waiting }),
  useCreateRefund: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateRefundRequest: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useLedgerAudit: () => ({ items: [], isLoading: false, isFetchingNextPage: false, hasMore: false, loadMore: vi.fn(), error: null, errorStatus: undefined, loadMoreFailed: false, refetch: vi.fn() }),
  useUserDisplayNames: () => ({}),
  useUserDisplayNamesState: () => ({ names: {}, loading: false }),
  useStudentNames: () => ({ names: {}, loading: false }),
  auditShares: () => [],
}))
vi.mock('../../../../lib/share-receipt', () => ({ useShareReceipt: () => ({ mutate: vi.fn(), isPending: false }) }))
vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', timeFormat: '24h', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, numberFormat: 'south_asian', locale: 'en-US', weekStartsOn: 'sunday' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ paymentId: 'pay-1189' }),
  useSearch: () => h.search,
  useNavigate: () => h.navigate,
  Link: ({ children, className }: { children: React.ReactNode; className?: string }) => <a className={className}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const text = parent[leaf] as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }), normalizePlatformLanguage: (l: string) => l }
})
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))

import { toast } from 'sonner'
import FinanceReceiptPage from '../receipt'

const R = en.receiptDetail.record

const RECEIPT: Receipt = {
  receiptNumber: 'R-1189',
  paymentId: 'pay-1189',
  invoiceNumber: 'INV-2083-0533',
  transactionId: '0F4K9QZ',
  studentName: 'Aarav Sharma',
  studentId: 'stu-aarav',
  schoolName: 'Saraswati Secondary School',
  schoolAddress: 'Kathmandu-4, Maharajgunj',
  paidDate: '2026-12-16',
  amount: 6300,
  currency: 'NPR',
  gateway: 'esewa',
  gatewayDisplayName: 'eSewa',
  lineItems: [
    { description: 'Poush tuition', amount: 3500, taxAmount: 0, total: 3500 },
    { description: 'Poush transport, Route 3', amount: 2800, taxAmount: 0, total: 2800 },
  ],
  subtotal: 6300,
  taxTotal: 0,
  discountTotal: 0,
  grandTotal: 6300,
  taxBreakdown: { panNumber: '301234567', taxableAmount: 6300, taxAmount: 0 },
  // The backend's receipt.paidBy is the staff member who recorded the payment (resolveRecordedBy).
  paidBy: 'Kishor KC',
}

const payment = (o: Partial<Payment> = {}): Payment =>
  ({ id: 'pay-1189', invoiceId: 'inv-533', status: 'completed', amount: 6300, gateway: 'esewa', paidAt: '2026-12-16T03:56:00Z', createdByName: 'Kishor KC', payerName: 'Sarita Sharma', gradeLevel: '4', refunds: [], ...o }) as Payment

beforeEach(() => {
  h.receipt = RECEIPT
  h.payment = payment()
  h.invoices = { 'inv-533': { id: 'inv-533', invoiceNumber: 'INV-2083-0533', amountDue: 0, status: 'paid' } }
  h.search = {}
  h.receiptError = null
  h.manage = true
  h.approver = false
  h.waiting = []
  h.navigate.mockReset()
  h.voidMutate.mockReset().mockResolvedValue({})
})
afterEach(cleanup)

const wrong = () => screen.queryByRole('heading', { name: R.wrong })?.closest('section') ?? null

describe('the receipt record', () => {
  it('leads with the status word, the code and day, and the amount at hero size in the display face', () => {
    render(<FinanceReceiptPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Receipt R-1189' })).toBeTruthy()
    expect(screen.getAllByText('Paid').length).toBeGreaterThan(0)
    expect(screen.getByText('Received by eSewa')).toBeTruthy()
    const hero = screen.getByText('6,300', { selector: 'p.figure-hero' })
    expect(hero.querySelector('small')?.textContent).toMatch(/NPR|रू/)
  })

  it('says who it was from, and each bill it paid is a link', () => {
    render(<FinanceReceiptPage />)
    expect(screen.getAllByText('Aarav Sharma').length).toBeGreaterThan(0)
    expect(screen.getByText('Grade 4 · paid by Sarita Sharma')).toBeTruthy()
    expect(document.querySelector('a[href="/finance/invoices/inv-533"]')).toBeTruthy()
    expect(screen.getByText(/now paid/)).toBeTruthy()
  })

  it('draws the paper as the family received it: school and PAN, received from, total, amount in words, who received it', () => {
    render(<FinanceReceiptPage />)
    const paper = screen.getByRole('region', { name: R.theReceipt })
    expect(within(paper).getByText('Kathmandu-4, Maharajgunj · PAN 301234567')).toBeTruthy()
    expect(within(paper).getByText(R.receivedFrom)).toBeTruthy()
    expect(within(paper).getByText(R.totalReceived)).toBeTruthy()
    expect(within(paper).getByText(/eSewa, ref\. 0F4K9QZ/)).toBeTruthy()
    expect(within(paper).getByText('Received by Kishor KC')).toBeTruthy()
    expect(within(paper).getByText(R.stampPaid)).toBeTruthy()
  })

  it('an accountant asks to refund; void sits beside it, both danger words', () => {
    render(<FinanceReceiptPage />)
    const group = wrong()!
    expect(within(group).getByText(R.askRefund)).toBeTruthy()
    expect(within(group).getByText(R.askRefundSub)).toBeTruthy()
    expect(within(group).queryByText(R.refund)).toBeNull()
    expect(within(group).getByText(R.void)).toBeTruthy()
  })

  it('the principal or an admin refunds directly', () => {
    h.approver = true
    render(<FinanceReceiptPage />)
    const group = wrong()!
    expect(within(group).getByText(R.refund)).toBeTruthy()
    expect(within(group).queryByText(R.askRefund)).toBeNull()
  })

  it('a vice principal sees the receipt without any way to reverse it', () => {
    h.manage = false
    render(<FinanceReceiptPage />)
    expect(wrong()).toBeNull()
    expect(screen.queryByText(R.void)).toBeNull()
  })

  it('a voided receipt has nothing to reverse and is stamped Void', () => {
    h.payment = payment({ status: 'cancelled' })
    render(<FinanceReceiptPage />)
    expect(wrong()).toBeNull()
    expect(screen.getByText(R.voidedLine)).toBeTruthy()
    expect(within(screen.getByRole('region', { name: R.theReceipt })).getByText(R.stampVoid)).toBeTruthy()
  })

  it('a refund waiting for approval shows on the receipt', () => {
    h.waiting = [{ id: 'rr-1', paymentId: 'pay-1189', amount: 2000, status: 'pending_approval' }]
    render(<FinanceReceiptPage />)
    expect(screen.getByText(/A refund of .*2,000 waits for the principal's approval/)).toBeTruthy()
  })

  it('opens the refund sheet from the danger row', async () => {
    render(<FinanceReceiptPage />)
    fireEvent.click(within(wrong()!).getByText(R.askRefund))
    expect(await screen.findByRole('dialog', { name: en.refundSheet.askTitle })).toBeTruthy()
  })

  it("never names the staff member who recorded the payment as the refund's payee: with no payer it says the payer", async () => {
    h.approver = true
    h.receipt = { ...RECEIPT, paidBy: 'Kishor KC' }
    h.payment = payment({ paidBy: 'u-kishor', payerName: undefined })
    render(<FinanceReceiptPage />)
    fireEvent.click(within(wrong()!).getByText(R.refund))
    const sheet = await screen.findByRole('dialog', { name: en.refundSheet.title })
    expect(within(sheet).getByText(/from the payer$/)).toBeTruthy()
    expect(within(sheet).queryByText(/Kishor KC|Aarav/)).toBeNull()
  })

  it('never calls the staff member who recorded the payment its payer on the record or the paper', () => {
    h.payment = payment({ payerName: undefined })
    render(<FinanceReceiptPage />)
    expect(screen.queryByText(/paid by Kishor KC/)).toBeNull()
    expect(within(screen.getByRole('region', { name: R.theReceipt })).queryByText('Kishor KC', { selector: 'b' })).toBeNull()
  })

  it("names the guardian who paid as the refund's payee", async () => {
    h.approver = true
    h.receipt = { ...RECEIPT, paidBy: 'Kishor KC' }
    h.payment = payment({ payerName: 'Sarita Sharma' })
    render(<FinanceReceiptPage />)
    fireEvent.click(within(wrong()!).getByText(R.refund))
    const sheet = await screen.findByRole('dialog', { name: en.refundSheet.title })
    expect(within(sheet).getByText(/from Sarita Sharma$/)).toBeTruthy()
  })

  it('voids through the one void alert, with a reason, and stays on the page', async () => {
    render(<FinanceReceiptPage />)
    fireEvent.click(within(wrong()!).getByText(R.void))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Recorded twice' } })
    fireEvent.click(within(dialog).getByRole('button', { name: en.receiptDetail.phone.void.confirm }))
    await waitFor(() => expect(h.voidMutate).toHaveBeenCalledWith({ paymentId: 'pay-1189', data: { reason: 'Recorded twice' } }))
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(h.navigate).not.toHaveBeenCalled()
  })

  it('a spread payment lists each bill it paid, each a link', () => {
    h.payment = payment({
      invoiceId: null,
      applications: [
        { targetType: 'invoice', invoiceId: 'inv-a', amount: 4300 },
        { targetType: 'invoice', invoiceId: 'inv-b', amount: 2000 },
      ],
    } as Partial<Payment>)
    render(<FinanceReceiptPage />)
    expect(document.querySelector('a[href="/finance/invoices/inv-a"]')).toBeTruthy()
    expect(document.querySelector('a[href="/finance/invoices/inv-b"]')).toBeTruthy()
  })
})

describe('a payment without a receipt', () => {
  it('pending: the payment record, never a receipt', () => {
    h.payment = payment({ status: 'pending', paidAt: null, updatedAt: '2026-12-16', metadata: {} } as Partial<Payment>)
    render(<FinanceReceiptPage />)
    expect(screen.queryByRole('region', { name: R.theReceipt })).toBeNull()
    expect(screen.getByText(/This payment is/)).toBeTruthy()
  })

  it('still shows the error when the payment itself cannot be read', () => {
    h.receipt = undefined
    h.receiptError = { response: { status: 404 } }
    h.payment = undefined
    render(<FinanceReceiptPage />)
    expect(screen.getByText(en.error.receiptNotFound)).toBeTruthy()
  })
})

describe('on a phone', () => {
  beforeEach(() => setPhone())
  afterAll(() => resetViewport())

  it('the dock carries Print and Share, and the paper follows under The receipt', () => {
    render(<FinanceReceiptPage />)
    expect(screen.getByRole('button', { name: R.print })).toBeTruthy()
    expect(screen.getByRole('button', { name: R.share })).toBeTruthy()
    expect(screen.getByRole('region', { name: R.theReceipt })).toBeTruthy()
    expect(within(wrong()!).getByText(R.askRefund)).toBeTruthy()
  })
})
