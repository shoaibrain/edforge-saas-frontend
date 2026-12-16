/**
 * Void a receipt on a phone (#717 I3): the bar's More menu, then one centred
 * alert naming the money and each student, with a required reason and a
 * primary (not red) Void receipt. A voided receipt has no menu and a neutral
 * Voided badge.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import en from '@edforge/i18n/locales/en/payments.json'

const h = vi.hoisted(() => ({
  receipt: undefined as unknown,
  payment: undefined as unknown,
  navigate: vi.fn(),
  voidMutate: vi.fn(),
  canReverse: true,
}))

// Void and refund need the delete-billing permission; these specs are about
// the receipt itself, so the reader holds it.
vi.mock('@edforge/abac', () => ({ usePermission: () => h.canReverse }))

vi.mock('@edforge/finance-services', () => ({
  usePaymentReceipt: () => ({ data: h.receipt, isLoading: false, isPending: false, error: null, refetch: vi.fn() }),
  usePayment: () => ({ data: h.payment, isLoading: false }),
  useInvoice: () => ({ data: undefined }),
  useDownloadReceiptPdf: () => ({ mutate: vi.fn(), isPending: false }),
  useVoidPayment: () => ({ mutateAsync: h.voidMutate, isPending: false }),
}))
vi.mock('../../../../lib/share-receipt', () => ({ useShareReceipt: () => ({ mutate: vi.fn(), isPending: false }) }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
}))
vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ paymentId: 'pay-9' }),
  useSearch: () => ({}),
  useNavigate: () => h.navigate,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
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

const RECEIPT = {
  receiptNumber: 'R-1182', paymentId: 'pay-9', invoiceNumber: 'INV-1', transactionId: 'pay-9', studentName: 'Rohan Shrestha', studentId: 'stu-1',
  schoolName: 'Test School', paidDate: '2026-11-22', amount: 8000, currency: 'NPR', gateway: 'cash', gatewayDisplayName: 'Cash',
  lineItems: [{ description: 'Tuition · Mangsir', amount: 8000, taxAmount: 0, total: 8000 }],
  subtotal: 8000, taxTotal: 0, discountTotal: 0, grandTotal: 8000, taxBreakdown: { taxableAmount: 8000, taxAmount: 0 },
}
const PAYMENT = { id: 'pay-9', invoiceId: 'inv-1', status: 'completed', amount: 8000, gateway: 'cash', receiptNumber: 'R-1182', studentName: 'Rohan Shrestha' }

beforeAll(() => setPhone())
afterAll(() => resetViewport())
beforeEach(() => {
  cleanup()
  h.receipt = RECEIPT
  h.payment = PAYMENT
  h.canReverse = true
  h.navigate.mockReset()
  h.voidMutate.mockReset().mockResolvedValue({})
})

const openVoid = async () => {
  fireEvent.click(screen.getByRole('button', { name: en.receiptDetail.moreActions }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Void receipt' }))
  return screen.findByRole('alertdialog')
}

describe('void a receipt on a phone', () => {
  it('asks in one alert, naming the money and the student, and needs a reason', async () => {
    render(<FinanceReceiptPage />)
    const alert = await openVoid()
    expect(within(alert).getByText('Void receipt R-1182?')).toBeTruthy()
    expect(alert.textContent).toMatch(/8,000 goes back on Rohan Shrestha's account as owed\. This can't be undone\./)
    const confirm = within(alert).getByRole('button', { name: 'Void receipt' }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    expect(confirm.className).not.toContain('action-danger')
    fireEvent.change(within(alert).getByRole('textbox', { name: 'Reason' }), { target: { value: 'Wrong student' } })
    expect(confirm.disabled).toBe(false)
    fireEvent.click(confirm)
    await waitFor(() => expect(h.voidMutate).toHaveBeenCalledWith({ paymentId: 'pay-9', data: { reason: 'Wrong student' } }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(en.paymentsList.voidSuccess))
  })

  it('names each student of a split payment', async () => {
    h.payment = {
      ...PAYMENT,
      targets: [
        { kind: 'invoice', invoiceId: 'i1', invoiceNumber: 'INV-1', studentId: 's1', studentName: 'Rohan Shrestha', amount: 5000 },
        { kind: 'invoice', invoiceId: 'i2', invoiceNumber: 'INV-2', studentId: 's2', studentName: 'Rita Shrestha', amount: 3000 },
      ],
    }
    render(<FinanceReceiptPage />)
    const alert = await openVoid()
    expect(alert.textContent).toMatch(/goes back on the accounts of Rohan Shrestha, Rita Shrestha as owed/)
  })

  it('Cancel closes the alert without voiding', async () => {
    render(<FinanceReceiptPage />)
    const alert = await openVoid()
    fireEvent.click(within(alert).getByRole('button', { name: en.actions.cancel }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(h.voidMutate).not.toHaveBeenCalled()
  })

  it('a voided receipt has no Void, and says Voided in neutral', () => {
    h.receipt = { ...RECEIPT, status: 'cancelled' }
    h.payment = { ...PAYMENT, status: 'cancelled', metadata: { voidedAt: '2026-11-22T07:00:00Z' } }
    render(<FinanceReceiptPage />)
    expect(screen.queryByRole('button', { name: en.receiptDetail.moreActions })).toBeNull()
    const badge = screen.getByText(en.receiptDetail.state.voided)
    expect(badge.className).toContain('background-tertiary')
    expect(badge.className).not.toContain('danger')
  })
  it('offers no Void to a role that cannot reverse money (a Vice Principal)', () => {
    h.canReverse = false
    render(<FinanceReceiptPage />)
    expect(screen.queryByRole('button', { name: en.receiptDetail.moreActions })).toBeNull()
  })
})
