/**
 * The receipt's money rules (design 2.0.2): only the principal approves, the
 * office never refunds or voids past what it may do itself, and the vice
 * principal only reads.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Payment, Receipt } from '@edforge/types'

const h = vi.hoisted(() => ({
  requestsFailed: false,
  zone: 'America/Denver',
  personas: ['accountant'] as string[],
  askFlag: false,
  today: '2027-02-10',
  payment: {} as unknown,
  waiting: [] as unknown[],
  audit: [] as unknown[],
  invoice: undefined as unknown,
  online: true,
  kept: undefined as Blob | undefined,
  saved: [] as unknown[][],
  calendar: 'gregorian',
  sheet: undefined as undefined | { rules?: boolean; onConfirm: (data: Record<string, unknown>) => Promise<void> },
}))

const idle = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }

vi.mock('@edforge/ui', async (load) => ({ ...(await load<Record<string, unknown>>()), useOnlineStatus: () => h.online }))
vi.mock('@edforge/abac', () => ({ usePersonas: () => h.personas, useFinanceFlag: () => h.askFlag }))
vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn() }))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: { principalName: 'Margaret Whitfield' } }) }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: vi.fn(), useFramePage: vi.fn() }))
vi.mock('@edforge/config/phone-chrome', () => ({ publishPhoneChrome: () => ({ release: vi.fn() }) }))
vi.mock('@edforge/finance-services', () => ({
  usePaymentReceipt: () => ({ dataUpdatedAt: 1, data: receipt, isLoading: false, isPending: false, refetch: vi.fn() }),
  usePayment: () => ({ data: h.payment, isLoading: false, refetch: vi.fn() }),
  useInvoice: () => ({ data: h.invoice }),
  useMoneyRequests: () => ({ state: h.requestsFailed ? 'failed' : h.askFlag ? 'ready' : 'off', refetch: vi.fn() }),
  usePaperDelivery: () => ({ data: [] }),
  useRefundRequests: (_: unknown, o?: { status?: string }) => ({ rows: o?.status === 'pending_approval' ? h.waiting : [] }),
  useLedgerAudit: () => ({ items: h.audit }),
  useUserDisplayNames: () => ({ cashier: 'Kevin Doyle' }),
  useMoneyApprovals: () => ({ data: { items: [] } }),
  useApproveRefund: () => idle,
  useDeclineRefund: () => idle,
  useWithdrawRefund: () => idle,
  useVoidPayment: () => idle,
  useCreateRefund: () => idle,
  useAskForRefund: () => idle,
  useAskForMoneyChange: () => idle,
  useDownloadReceiptPdf: () => idle,
}))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string, o?: { date?: string }) => (key.endsWith('.asOf') && o?.date ? `${key} ${o.date}` : key), i18n: { language: 'en' } }) }))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ format: (n: number) => `$${n}`, formatWhole: (n: number) => `$${n}` }) }))
vi.mock('@tanstack/react-router', () => ({ useParams: () => ({ paymentId: 'p1' }), useNavigate: () => vi.fn() }))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (pick: (s: { activeSchoolId: string }) => unknown) => pick({ activeSchoolId: 's1' }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ currency: 'USD', timezone: h.zone, calendarSystem: h.calendar }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => h.today, useSchoolTimeZone: () => h.zone }))
vi.mock('../../../../hooks/useCurrentUserName', () => ({ useCurrentUserName: () => 'Kevin Doyle' }))
vi.mock('../../../../lib/share-receipt', () => ({ useShareReceipt: () => idle, savePdfCopy: (...a: unknown[]) => h.saved.push(a), receiptFileName: () => 'R-1131.pdf' }))
vi.mock('../../../../lib/useKeptReceiptPdf', () => ({ useKeptReceiptPdf: () => ({ data: h.kept, isError: false, keep: vi.fn() }) }))
vi.mock('../../../../components/billing/payments/RefundPaymentDialog', () => ({ RefundPaymentDialog: (p: NonNullable<typeof h.sheet>) => { h.sheet = p; return null } }))
vi.mock('../../../../components/billing/payments/VoidReceiptAlert', () => ({ VoidReceiptAlert: () => null }))

import FinanceReceiptPage from '../receipt'

const receipt: Receipt = {
  receiptNumber: 'R-1131',
  paymentId: 'p1',
  invoiceNumber: 'INV-2026-0398',
  studentName: 'Amelia Adams',
  studentId: 'st1',
  studentNumber: 'N1',
  transactionId: 'p1',
  schoolName: 'Alder Ridge School',
  paidDate: '2027-01-28',
  amount: 7950,
  currency: 'USD',
  gateway: 'bank_transfer',
  gatewayDisplayName: 'Bank transfer',
  lineItems: [{ description: 'January tuition', amount: 7950, taxAmount: 0, total: 7950 }],
  subtotal: 7950,
  taxTotal: 0,
  discountTotal: 0,
  grandTotal: 7950,
  taxBreakdown: { taxableAmount: 7950, taxAmount: 0 },
  paidBy: 'Jennifer Adams',
}

const paid = { id: 'p1', invoiceId: 'i1', studentId: 'st1', status: 'completed', amount: 7950, gateway: 'bank_transfer', refunds: [], createdAt: '2027-01-28T23:15:00Z' } as unknown as Payment

const has = (name: RegExp) => screen.queryByRole('button', { name }) !== null

beforeEach(() => {
  Object.assign(h, { personas: ['accountant'], askFlag: false, requestsFailed: false, today: '2027-02-10', zone: 'America/Denver', payment: paid, waiting: [], audit: [], invoice: undefined, online: true, calendar: 'gregorian', kept: undefined, saved: [] })
})
afterEach(cleanup)

describe('receipt money rules', () => {
  it('gives the accountant no refund and no void after the day closes while requests are off', () => {
    render(<FinanceReceiptPage />)
    expect(has(/receiptPage\.(refund|askRefund)/)).toBe(false)
    expect(has(/receiptPage\.(void|askVoid)/)).toBe(false)
  })

  it('lets the admin refund and void on any day while the school has no money rule', () => {
    h.personas = ['admin']
    render(<FinanceReceiptPage />)
    expect(has(/^receiptPage\.refund/)).toBe(true)
    expect(has(/^receiptPage\.void/)).toBe(true)
  })

  it('lets the admin refund and void alone once the school has the money rule', () => {
    h.personas = ['admin']
    h.askFlag = true
    render(<FinanceReceiptPage />)
    expect(has(/^receiptPage\.refund/)).toBe(true)
    expect(has(/^receiptPage\.void/)).toBe(true)
    expect(has(/receiptPage\.ask/)).toBe(false)
  })

  it('lets the accountant void on the day the money was taken, and still not refund', () => {
    h.today = '2027-01-28'
    render(<FinanceReceiptPage />)
    expect(has(/^receiptPage\.void/)).toBe(true)
    expect(has(/receiptPage\.(refund|askRefund)/)).toBe(false)
  })

  it('has the office ask, never do, once the server holds requests', () => {
    h.askFlag = true
    render(<FinanceReceiptPage />)
    expect(has(/receiptPage\.askRefund/)).toBe(true)
    expect(has(/receiptPage\.askVoid/)).toBe(true)
    expect(has(/^receiptPage\.(refund|void)/)).toBe(false)
  })

  it('offers no refund and no void while the requests could not be read', () => {
    h.personas = ['admin']
    h.askFlag = true
    h.requestsFailed = true
    render(<FinanceReceiptPage />)
    expect(has(/receiptPage\.(refund|askRefund|void|askVoid)/)).toBe(false)
  })

  it('lets the principal refund and void', () => {
    h.personas = ['principal']
    render(<FinanceReceiptPage />)
    expect(has(/^receiptPage\.refund/)).toBe(true)
    expect(has(/^receiptPage\.void/)).toBe(true)
  })

  it('gives the vice principal no money job', () => {
    h.personas = ['vice-principal']
    h.askFlag = true
    render(<FinanceReceiptPage />)
    expect(has(/receiptPage\.(refund|askRefund|void|askVoid)/)).toBe(false)
  })

  it('shows a waiting refund to the principal to decide, with no second job beside it', () => {
    h.askFlag = true
    h.personas = ['principal']
    h.waiting = [{ id: 'r1', paymentId: 'p1', amount: 1140, reason: 'Paid twice', requestedBy: 'cashier', createdAt: '2027-02-09T22:20:00Z' }]
    render(<FinanceReceiptPage />)
    expect(has(/receiptPage\.approveAmount/)).toBe(true)
    expect(has(/receiptPage\.decline/)).toBe(true)
    expect(has(/receiptPage\.(refund|askRefund|void|askVoid)/)).toBe(false)
  })
})

describe('the day a recorded moment falls on', () => {
  // Accountant may void on the day the money was taken: the school's day, either side of its midnight.
  it.each([
    ['America/Denver', '2027-02-11T06:59:00.000Z', true],
    ['America/Denver', '2027-02-10T06:59:00.000Z', false],
    ['Asia/Kathmandu', '2027-02-09T18:16:00.000Z', true],
    ['Asia/Kathmandu', '2027-02-09T18:14:00.000Z', false],
  ])('at a school in %s, a payment at %s', (zone, paidDate, takenToday) => {
    h.zone = zone
    const typed = receipt.paidDate
    receipt.paidDate = paidDate
    render(<FinanceReceiptPage />)
    expect(has(/receiptPage\.void/)).toBe(takenToday)
    receipt.paidDate = typed
  })
})

describe('receipt money facts', () => {
  it('names who entered a desk payment as the receiver, never as the payer', () => {
    receipt.paidBy = 'Kevin Doyle'
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptPage.receivedBy')).toBeTruthy()
    expect(screen.queryByText('Kevin Doyle')).toBeNull()
    expect(screen.queryByText('receiptPage.receivedFrom')).toBeNull()
    expect(screen.queryByText('receiptPage.asReceived')).toBeNull()
    expect(screen.queryByText(/receiptPage\.paidBy/)).toBeNull()
    receipt.paidBy = 'Jennifer Adams'
  })

  it('names the payer only when the payment records one', () => {
    h.payment = { ...paid, payerName: 'Jennifer Adams' }
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptPage.receivedFrom')).toBeTruthy()
    expect(screen.getByText('Jennifer Adams')).toBeTruthy()
  })

  it('names no receiver when the server has only the student’s name', () => {
    receipt.paidBy = receipt.studentName
    render(<FinanceReceiptPage />)
    expect(screen.queryByText('receiptPage.receivedBy')).toBeNull()
    receipt.paidBy = 'Jennifer Adams'
  })

  it('keeps the minus on a line that takes money off', () => {
    receipt.lineItems.push({ description: 'Sibling credit', amount: -50, taxAmount: 0, total: -50 })
    render(<FinanceReceiptPage />)
    expect(screen.getByText('−50')).toBeTruthy()
    receipt.lineItems.pop()
  })

  it('says what a partly refunded payment gave back, and lists the refund', () => {
    h.payment = { ...paid, status: 'partially_refunded', refunds: [{ id: 'f1', amount: 1425, reason: 'Refund request 0f8fad5b-d9cb-469f-a165-70867728950e: Nights away', status: 'completed', createdAt: '2027-02-10T16:00:00Z' }] }
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptPage.partlyRefunded')).toBeTruthy()
    const history = screen.getByRole('region', { name: 'receiptPage.history.title' }).textContent
    expect(history).toContain('receiptPage.history.refunded')
    expect(history).toContain('“Nights away”')
    expect(history).not.toContain('Refund request')
  })

  it('does not call a cheque paid until the bank clears it', () => {
    h.payment = { ...paid, gateway: 'cheque', clearance: 'pending' }
    render(<FinanceReceiptPage />)
    expect(screen.getAllByText('words.payment.chequeNotCleared').length).toBe(2)
    expect(screen.queryByText('receiptPage.status.completed')).toBeNull()
  })

  it('shows what had been credited when the receipt was issued, and nothing credited later', () => {
    h.payment = { ...paid, createdAt: '2027-01-28T18:00:00Z' }
    h.invoice = { amountDue: 0, adjustments: [{ amount: 300, createdAt: '2027-01-20T10:00:00Z' }, { amount: 45, createdAt: '2027-02-02T10:00:00Z' }] }
    render(<FinanceReceiptPage />)
    expect(screen.getByText('receiptPage.credited')).toBeTruthy()
    expect(screen.getByText('−300')).toBeTruthy()
  })

  it('holds the principal’s decision while offline', () => {
    Object.assign(h, { askFlag: true, personas: ['principal'], online: false, waiting: [{ id: 'r1', paymentId: 'p1', amount: 1140, reason: 'Paid twice', requestedBy: 'cashier', createdAt: '2027-02-09T22:20:00Z' }] })
    render(<FinanceReceiptPage />)
    const approve = screen.getByRole('button', { name: /receiptPage\.approveAmount/ })
    expect(approve).toBeDisabled()
    for (const b of screen.getAllByRole('button', { name: /receiptPage\.(share|print)/ })) expect(b).toBeDisabled()
    fireEvent.click(approve)
    expect(idle.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByText(/receiptPage\.offlineAsOf/)).toBeTruthy()
    h.online = true
  })
})

describe('what an ask for a refund sends', () => {
  const ask = async (data: Record<string, unknown>) => {
    h.askFlag = true
    render(<FinanceReceiptPage />)
    fireEvent.click(screen.getAllByRole('button', { name: /receiptPage\.askRefund/ })[0]!)
    idle.mutateAsync.mockClear()
    await act(async () => h.sheet!.onConfirm({ amount: 500, reason: 'Paid twice', ...data }))
    return idle.mutateAsync.mock.calls[0]![0]
  }

  it('the chosen bills and how the money goes back', async () => {
    const bills = [{ invoiceId: 'i1', amount: 500 }]
    expect(await ask({ bills, returnMethod: 'cash' })).toEqual({ paymentId: 'p1', bills, returnMethod: 'cash', reason: 'Paid twice' })
    expect(h.sheet!.rules).toBe(true)
  })

  it('the one bill where there is no choice', async () => {
    expect(await ask({ returnMethod: 'bank_transfer' })).toEqual({ paymentId: 'p1', invoiceId: 'i1', amount: 500, returnMethod: 'bank_transfer', reason: 'Paid twice' })
  })
})

describe('what happened to the money', () => {
  const refunded = { ...paid, status: 'refunded', createdAt: '2027-01-28T23:15:00Z', createdByName: 'Kevin Doyle', refunds: [{ id: 'f1', amount: 1425, reason: 'Nights away', status: 'completed', createdAt: '2027-02-10T16:50:00Z' }] }

  it('says who recorded it, then who sent the money back and why', () => {
    h.payment = refunded
    h.audit = [{ id: 'a1', action: 'payment.refunded', actorId: 'cashier', amount: 1425, reason: 'Nights away', occurredAt: '2027-02-10T16:50:00Z' }]
    render(<FinanceReceiptPage />)
    const history = screen.getByRole('region', { name: 'receiptPage.history.title' })
    expect(history.textContent).toContain('receiptPage.history.recorded')
    expect(history.textContent).toContain('4:15 PM')
    expect(history.textContent).toContain('receiptPage.history.refunded')
    expect(history.textContent).toContain('receiptPage.history.by')
    expect(history.textContent).toContain('“Nights away”')
  })

  it('still lists the refund when the audit trail names nobody', () => {
    h.payment = refunded
    render(<FinanceReceiptPage />)
    expect(screen.getByRole('region', { name: 'receiptPage.history.title' }).textContent).toContain('receiptPage.history.refunded')
  })

  it.each([[[]], [['parent']]])('is for the office only, not %j', (personas) => {
    h.personas = personas
    h.payment = refunded
    render(<FinanceReceiptPage />)
    expect(screen.queryByRole('region', { name: 'receiptPage.history.title' })).toBeNull()
  })
})

describe('receipt dates on a Bikram Sambat school', () => {
  it('names a previous balance by the same day as the Payments list', () => {
    h.calendar = 'bikram_sambat'
    h.payment = { ...paid, invoiceId: null, targets: [{ kind: 'previous_balance', studentId: 'st1', studentName: 'Amelia Adams', asOf: '2026-04-14', amount: 7950 }] }
    render(<FinanceReceiptPage />)
    expect(screen.getByText(/asOf 1 Baishakh 2083/)).toBeTruthy()
  })
})

describe('receipt paper', () => {
  it('prints no balance from the one bill, which is not the family account', () => {
    h.invoice = { id: 'i1', invoiceNumber: 'INV-2026-0398', amountDue: 1250, adjustments: [] }
    render(<FinanceReceiptPage />)
    expect(screen.getByLabelText(/theReceipt$/).textContent).not.toMatch(/owedNow|receiptPage\.balance|1250/)
  })
})

describe('a voided receipt whose bill was then cancelled', () => {
  it('does not call the bill paid', () => {
    h.payment = { ...paid, status: 'cancelled' } as Payment
    h.invoice = { id: 'i1', invoiceNumber: 'INV-2026-0398', amountDue: 0, status: 'cancelled', adjustments: [] }
    render(<FinanceReceiptPage />)
    expect(screen.queryByText(/nowPaid/)).toBeNull()
  })
})

describe('receipt with no connection', () => {
  const buttons = () => screen.getAllByRole('button', { name: /receiptPage\.(print|share)$/ }) as HTMLButtonElement[]

  it('turns share and print off when no copy of the paper was kept', () => {
    h.online = false
    render(<FinanceReceiptPage />)
    expect(buttons().every((b) => b.disabled)).toBe(true)
  })

  it('shares and prints the kept copy, and says so', () => {
    h.online = false
    h.kept = new Blob(['%PDF'], { type: 'application/pdf' })
    render(<FinanceReceiptPage />)
    expect(buttons().every((b) => !b.disabled)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /receiptPage\.print$/ }))
    expect(h.saved).toEqual([[h.kept, 'R-1131.pdf']])
    expect(screen.getByRole('status')).toHaveTextContent('receiptPage.offlineKept')
  })

  it('asks the server once back online, though the bill changed after the copy was kept', () => {
    h.kept = new Blob(['%PDF'], { type: 'application/pdf' })
    const page = render(<FinanceReceiptPage />)
    h.invoice = { id: 'i1', invoiceNumber: 'INV-2026-0398', amountDue: 100, status: 'issued', adjustments: [] }
    page.rerender(<FinanceReceiptPage />)
    fireEvent.click(screen.getByRole('button', { name: /receiptPage\.print$/ }))
    expect(idle.mutate).toHaveBeenCalled()
    expect(h.saved).toEqual([])
  })
})
