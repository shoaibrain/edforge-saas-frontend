/**
 * Payments on the shared table (F-4b): one sheet per viewer. The accountant
 * opens on the payments they took today, with the receipt and its time, the
 * method by name and Print as the row action; the principal opens on the
 * month's refunds and voids. Neither sheet ticks rows. A row opens its
 * receipt beside the list; a phone row reads "eSewa · 10:42 AM". With no
 * payment yet today the counter is open.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import { sheetProblems } from '@edforge/ui'
import en from '@edforge/i18n/locales/en/payments.json'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'

const state = vi.hoisted(() => ({
  rows: [] as unknown[],
  search: {} as Record<string, unknown>,
  navigate: vi.fn(),
  accountant: true,
  canReverse: true,
  print: vi.fn(),
  promised: [] as unknown[],
  approver: true,
  request: vi.fn(),
  refund: vi.fn(),
  waiting: [] as unknown[],
  approvals: [] as unknown[],
  decide: vi.fn(),
  voids: vi.fn(),
  toast: vi.fn(),
}))

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: state.toast, info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return {
    ABACContext: createContext({ user: { id: 'u-me' } }),
    useFinanceFlag: () => false,
    useIsConcessionApprover: () => state.approver,
    useIsSchoolAccountant: () => state.accountant,
    usePermission: (action: string) => (action === 'delete' ? state.canReverse : true),
  }
})
vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useSchoolPaymentHistory: () => ({ data: state.rows, isLoading: false, isError: false, refetch: vi.fn() }),
    useCloseDrawer: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useVoidPayment: () => ({ mutateAsync: state.voids, isPending: false }),
    useFinanceApprovals: (schoolId: string | null, enabled: boolean) => ({ data: schoolId && enabled ? { schoolId, items: state.approvals, counts: {}, kinds: ['refund'], truncated: false } : undefined }),
    useDecideRefund: () => ({ mutateAsync: state.decide, isPending: false }),
    useCreateRefund: () => ({ mutateAsync: state.refund, isPending: false }),
    useCreateRefundRequest: () => ({ mutateAsync: state.request, isPending: false }),
    useWaitingRefundRequests: (schoolId: string | null) => ({ data: schoolId ? state.waiting : undefined }),
    useDownloadReceiptPdf: () => ({ mutate: state.print, isPending: false, isError: false }),
    useFamilySummary: () => ({ data: { familyId: 'fam-1', familyName: 'Sharma', members: [], totals: { balance: 3200, openAmountDue: 3200 } } }),
    useStudentAccountsInfinite: () => ({ items: state.promised, isLoading: false, isError: false, hasNextPage: false }),
    useSchoolFamilies: () => ({ data: [] }),
  }
})
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-06-02', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', locale: 'en-US', dateFormat: 'YYYY-MM-DD', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => state.navigate, useSearch: () => state.search }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const plural = typeof options.count === 'number' ? parent[`${leaf}_${options.count === 1 ? 'one' : 'other'}`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return (options.defaultValue as string) ?? key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return {
    useTranslation: () => ({ t, i18n: { language: 'en' } }),
    Trans: ({ i18nKey, values }: { i18nKey: string; values: Record<string, unknown> }) => t(i18nKey, values).replace(/<\/?b>/g, ''),
    normalizePlatformLanguage: (l: string) => l,
  }
})

import PaymentsPage from '../index'
import { paymentsSheet, studentIdOf, type PaymentsSheetDeps } from '../../../../components/billing/payments-table/payments-sheet'

const base = { schoolId: 's-1', currency: 'NPR', status: 'completed', refunds: [], metadata: {}, familyId: 'fam-1', updatedAt: '2026-06-02' }
// 10:42 AM in Kathmandu (UTC+5:45).
const at = (day: string, utc = '04:57') => ({ paidAt: `${day}T${utc}:00Z`, createdAt: `${day}T${utc}:00Z` })
const MINE_ESEWA = { ...base, ...at('2026-06-02'), id: 'p-1', receiptNumber: 'R-1189', gateway: 'esewa', amount: 6300, studentId: 'st-1', studentName: 'Aarav Sharma', gradeLevel: '6', invoiceId: 'inv-1', invoiceNumber: 'INV-2083-0533', paidBy: 'u-me', createdByName: 'Kishor KC', payerName: 'Sarita Sharma' }
const MINE_CASH = { ...base, ...at('2026-06-02', '04:15'), id: 'p-2', receiptNumber: 'R-1188', gateway: 'cash', amount: 2000, studentId: 'st-2', studentName: 'Anu Thapa', gradeLevel: '3', invoiceId: 'inv-2', invoiceNumber: 'INV-2083-0410', paidBy: 'u-me', createdByName: 'Kishor KC' }
const THEIRS = { ...base, ...at('2026-06-02', '05:30'), id: 'p-3', receiptNumber: 'R-1190', gateway: 'cash', amount: 4500, studentId: 'st-3', studentName: 'Bimal Rai', gradeLevel: '8', invoiceId: 'inv-3', invoiceNumber: 'INV-2083-0600', paidBy: 'u-admin', createdByName: 'Asha Thapa' }
const REFUNDED = {
  ...base,
  ...at('2026-05-31'),
  id: 'p-4',
  receiptNumber: 'R-1176',
  gateway: 'esewa',
  amount: 2000,
  status: 'refunded',
  studentId: 'st-4',
  studentName: 'Hari Gurung',
  gradeLevel: '5',
  invoiceId: 'inv-4',
  invoiceNumber: 'INV-2083-0300',
  paidBy: 'u-me',
  createdByName: 'Kishor KC',
  payerName: 'Maya Gurung',
  refunds: [{ id: 'r-1', paymentId: 'p-4', amount: 2000, reason: 'Paid twice for Poush', status: 'completed', refundedAt: '2026-05-31T09:00:00Z', createdAt: '2026-05-31T09:00:00Z' }],
}
const VOIDED = { ...base, ...at('2026-06-01'), id: 'p-5', receiptNumber: 'R-1167', gateway: 'cash', amount: 3500, status: 'cancelled', metadata: { voidReason: 'Wrong student chosen', voidedAt: '2026-06-01T06:00:00Z' }, studentId: 'st-5', studentName: 'Rita Shah', gradeLevel: '7', invoiceId: 'inv-5', invoiceNumber: 'INV-2083-0350', paidBy: 'u-me', createdByName: 'Kishor KC' }
const ALL = [MINE_ESEWA, MINE_CASH, THEIRS, REFUNDED, VOIDED]

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <PaymentsPage />
    </QueryClientProvider>,
  )
}

const grid = () => screen.getByRole('grid')
const heads = () => within(grid()).getAllByRole('columnheader').map((h) => h.textContent?.trim())
const pressed = () => screen.getAllByRole('button', { pressed: true }).map((b) => b.textContent)
const lastSearch = () => (state.navigate.mock.calls.at(-1)?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> }).search({})

beforeEach(() => {
  cleanup()
  resetViewport()
  setDesktop({ width: 1440 })
  state.rows = ALL
  state.search = {}
  state.navigate.mockReset()
  state.print.mockReset()
  state.accountant = true
  state.canReverse = true
  state.promised = []
  state.approver = true
  state.request.mockReset().mockResolvedValue({})
  state.refund.mockReset().mockResolvedValue({})
  state.waiting = []
  state.approvals = []
  state.decide.mockReset().mockResolvedValue({})
  state.voids.mockReset().mockResolvedValue({})
  state.toast.mockReset()
})
afterAll(() => resetViewport())

describe('the sheets', () => {
  it('pictures the student its targets name when the payment carries no student id, and nobody when they name two', () => {
    const target = (studentId: string) => ({ kind: 'invoice', invoiceId: `inv-${studentId}`, invoiceNumber: 'INV', studentId, studentName: studentId, amount: 1 })
    expect(studentIdOf({ studentId: 'st-1' } as never)).toBe('st-1')
    expect(studentIdOf({ targets: [target('st-2'), target('st-2')] } as never)).toBe('st-2')
    expect(studentIdOf({ targets: [target('st-2'), target('st-3')] } as never)).toBeUndefined()
    expect(studentIdOf({} as never)).toBeUndefined()
  })

  it('are sound for both viewers: no bulk actions, one row action at most', () => {
    const d = { t: (k: string) => k, money: String, figure: String, time: () => '', day: String, timeZone: undefined, method: String, word: () => null, name: () => '', cls: () => '', monthLabel: 'Jestha', methods: [], takers: [], onPrint: () => {} } as PaymentsSheetDeps
    for (const persona of ['accountant', 'leader'] as const) {
      const sheet = paymentsSheet(persona, d)
      expect(sheetProblems(sheet)).toEqual([])
      expect(sheet.bulk).toBeUndefined()
    }
    expect(paymentsSheet('leader', d).action).toBeUndefined()
  })
})

describe('the accountant', () => {
  it('opens on Today, mine: student, receipt and time, method by name, amount, and Print; no checkbox column', () => {
    renderPage()
    expect(heads()).toEqual(['Student', 'Receipt', 'Paid by', 'Amount', 'Action'])
    expect(pressed()).toEqual(['Today, mine2'])
    expect(within(grid()).queryAllByRole('checkbox')).toHaveLength(0)
    const rows = within(grid()).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    const first = within(rows[0]!)
    expect(first.getByText('Aarav Sharma')).toBeTruthy()
    expect(first.getByText('R-1189')).toBeTruthy()
    expect(first.getByText('10:42 AM')).toBeTruthy()
    expect(first.getByText('eSewa')).toBeTruthy()
    expect(first.getByText('6,300')).toBeTruthy()
    expect(screen.queryByText('Bimal Rai')).toBeNull()
    expect(screen.getByText('2 payments, NPR 8,300, all taken by you')).toBeTruthy()
  })

  it('prints a receipt from its row without opening it', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Print again R-1189' }))
    expect(state.print).toHaveBeenCalledWith(expect.objectContaining({ paymentId: 'p-1', receiptNumber: 'R-1189' }))
  })

  it('offers the other presets with their counts, and Today, everyone names one taker when there is one', () => {
    renderPage()
    for (const label of ['Today, everyone', 'Refunds and voids']) expect(screen.getByRole('button', { name: new RegExp(label) })).toBeTruthy()
    cleanup()
    state.search = { show: 'today' }
    renderPage()
    expect(within(grid()).getAllByRole('row').slice(1)).toHaveLength(3)
    expect(screen.getByText('3 payments, NPR 12,800')).toBeTruthy()
  })

  it('?view=cards draws a card per payment with the amount, and ?show keeps the preset', () => {
    state.search = { view: 'cards', show: 'today' }
    renderPage()
    expect(screen.queryByRole('grid')).toBeNull()
    expect(screen.getByText('Aarav Sharma').closest('[data-row-id]')).toHaveTextContent('NPR')
    expect(screen.getAllByRole('radio').some((r) => r.getAttribute('aria-checked') === 'true')).toBe(true)
  })

  it('opens a payment beside the list: the bill it paid, what the family owes now, Print again, Share, Refund and Void', () => {
    renderPage()
    fireEvent.click(within(grid()).getByText('Aarav Sharma'))
    expect(lastSearch()).toMatchObject({ sel: 'p-1' })
    cleanup()
    state.search = { sel: 'p-1' }
    renderPage()
    const card = within(screen.getByRole('complementary'))
    expect(card.getByText('Received · 10:42 AM · eSewa')).toBeTruthy()
    expect(card.getByText('from Sarita Sharma')).toBeTruthy()
    expect(card.getByRole('button', { name: 'INV-2083-0533' })).toBeTruthy()
    expect(card.getByText('NPR 3,200')).toBeTruthy()
    expect(card.getByText('You')).toBeTruthy()
    for (const name of ['Print again', 'Share', 'Refund', 'Void receipt', 'Open the receipt']) expect(card.getByRole('button', { name })).toBeTruthy()
  })

  it('leaves Refund and Void out for a role that may not reverse money', () => {
    state.canReverse = false
    state.search = { sel: 'p-1' }
    renderPage()
    const card = within(screen.getByRole('complementary'))
    expect(card.queryByRole('button', { name: 'Refund' })).toBeNull()
    expect(card.queryByRole('button', { name: 'Void receipt' })).toBeNull()
  })

  it('asks the principal for a refund when the accountant may not approve one: nothing is recorded, the request waits', async () => {
    state.approver = false
    state.search = { sel: 'p-1' }
    renderPage()
    const card = within(screen.getByRole('complementary'))
    expect(card.queryByRole('button', { name: 'Refund' })).toBeNull()
    expect(card.getByText(en.paymentsTable.quick.askRefundLine)).toBeTruthy()
    fireEvent.click(card.getByRole('button', { name: en.paymentsTable.quick.askRefund }))
    const sheet = within(await screen.findByRole('dialog'))
    fireEvent.change(sheet.getByLabelText(/^Why/), { target: { value: 'Paid twice' } })
    fireEvent.click(sheet.getByRole('button', { name: /Ask the principal to approve/ }))
    fireEvent.click(await screen.findByRole('button', { name: en.refundSheet.send }))
    await waitFor(() => expect(state.request).toHaveBeenCalledWith({ paymentId: 'p-1', invoiceId: 'inv-1', amount: 6300, reason: 'Paid twice' }))
    expect(state.refund).not.toHaveBeenCalled()
    await waitFor(() => expect(state.toast).toHaveBeenCalledWith(en.refundSheet.sent))
    expect(state.toast.mock.calls.flat().join(' ')).not.toMatch(/Refund recorded/)
  })

  it('shows a refund the accountant asked for as waiting, and offers no second ask', () => {
    state.approver = false
    state.waiting = [{ id: 'rr-1', paymentId: 'p-1', invoiceId: 'inv-1', amount: 2000, reason: 'Paid twice', status: 'pending_approval' }]
    state.search = { sel: 'p-1' }
    renderPage()
    const card = within(screen.getByRole('complementary'))
    expect(card.getByRole('status').textContent).toBe('A refund of NPR 2,000 waits for the principal. Hand nothing back until it is approved.')
    expect(card.queryByRole('button', { name: en.paymentsTable.quick.askRefund })).toBeNull()
  })

  it('gives an accountant who only proposes no Void: a void reverses a payment, and the API has no void request yet', () => {
    state.approver = false
    state.search = { sel: 'p-1' }
    renderPage()
    const card = within(screen.getByRole('complementary'))
    expect(card.getByRole('button', { name: en.paymentsTable.quick.askRefund })).toBeTruthy()
    expect(card.queryByRole('button', { name: 'Void receipt' })).toBeNull()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(state.voids).not.toHaveBeenCalled()
  })

  it('refunds over no waiting ask, even for an accountant who may approve', () => {
    state.waiting = [{ id: 'rr-1', paymentId: 'p-1', invoiceId: 'inv-1', amount: 2000, reason: 'Paid twice', status: 'pending_approval' }]
    state.search = { sel: 'p-1' }
    renderPage()
    const card = within(screen.getByRole('complementary'))
    expect(card.queryByRole('button', { name: 'Refund' })).toBeNull()
    expect(card.getByText('A refund of NPR 2,000 waits for approval')).toBeTruthy()
  })

  it('says it took nothing today when only someone else did, never that there are no payments', () => {
    state.rows = [THEIRS]
    renderPage()
    expect(screen.getByText('Today · 1 payment, NPR 4,500')).toBeTruthy()
    expect(screen.getByText(en.paymentsTable.empty.mine)).toBeTruthy()
    expect(screen.queryByText(/No payments yet/)).toBeNull()
  })

  it('reads on a phone as the student, the method and time, and the amount', () => {
    setPhone()
    renderPage()
    expect(screen.queryByRole('grid')).toBeNull()
    expect(screen.getByText('eSewa · 10:42 AM')).toBeTruthy()
    expect(screen.getByText('NPR 6,300')).toBeTruthy()
  })

  it('shows the open counter and the families who promised to pay today when nobody has taken a payment', () => {
    state.rows = [REFUNDED, VOIDED]
    state.promised = [{ studentId: 'st-9', studentName: 'Sunita Lama', balance: 9000, promise: { id: 'pr-9', amount: 2000, promisedDate: '2026-06-02', state: 'pending' } }]
    renderPage()
    expect(screen.getByRole('heading', { name: 'The counter is open' })).toBeTruthy()
    expect(screen.getByText('No payments yet today. One family said they would come in.')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: /Take NPR 2,000/ }))
    expect(state.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/payments/record', search: { studentId: 'st-9' } }))
  })
})

describe('the principal', () => {
  beforeEach(() => {
    state.accountant = false
  })

  it('opens on Refunds and voids: student, amount, what happened and why, taken by; no checkbox, no row action', () => {
    renderPage()
    expect(heads()).toEqual(['Student', 'Amount', 'What happened', 'Taken by'])
    expect(pressed()).toEqual(['Refunds and voids2'])
    expect(within(grid()).queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /Print again/ })).toBeNull()
    const rows = within(grid()).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByText('Voided')).toBeTruthy()
    expect(within(rows[0]!).getByText('Wrong student chosen')).toBeTruthy()
    expect(within(rows[1]!).getByText('Refunded')).toBeTruthy()
    expect(within(rows[1]!).getByText('Paid twice for Poush')).toBeTruthy()
    expect(within(rows[1]!).getByText('Kishor KC')).toBeTruthy()
    expect(screen.getByText('2 this month, NPR 5,500 in all')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Taken by/ })).toBeTruthy()
  })

  it('opens a reversal beside the list: the original receipt, who took it, how the money went back, and the statement', () => {
    state.search = { sel: 'p-4' }
    renderPage()
    const card = within(screen.getByRole('complementary'))
    expect(card.getByRole('button', { name: 'R-1176' })).toBeTruthy()
    expect(card.getByText('Kishor KC')).toBeTruthy()
    expect(card.getByText('To the guardian by eSewa, same day')).toBeTruthy()
    expect(card.getByRole('button', { name: 'Open statement' })).toBeTruthy()
    expect(card.queryByRole('button', { name: 'Refund' })).toBeNull()
  })

  it('says there are no refunds or voids this month when a payment came in today, never that there are no payments', () => {
    state.rows = [MINE_ESEWA]
    renderPage()
    expect(screen.getByText('Today · 1 payment, NPR 6,300')).toBeTruthy()
    expect(pressed()).toEqual(['Refunds and voids0'])
    expect(screen.getByText('No refunds or voids this month')).toBeTruthy()
    expect(screen.queryByText(/No payments yet/)).toBeNull()
  })

  const ASK = { id: 'rr-1', paymentId: 'p-1', invoiceId: 'inv-1', amount: 2000, reason: 'Paid twice', status: 'pending_approval', requestedBy: 'u-acct' }
  const item = (canApprove: boolean, canDecline: boolean) => ({
    kind: 'refund',
    id: 'rr-1',
    summary: 'Paid twice',
    studentIds: ['st-1'],
    amount: 2000,
    requestedBy: 'u-acct',
    requestedAt: '2026-06-02T05:00:00Z',
    canApprove,
    canDecline,
    approve: { method: 'POST', path: '/finance/schools/s-1/refunds/rr-1/approve' },
    decline: { method: 'POST', path: '/finance/schools/s-1/refunds/rr-1/reject' },
  })

  it('sees the accountant\'s waiting ask on the payment and approves it as the one filled step; there is no Refund to go around it', async () => {
    state.waiting = [ASK]
    state.approvals = [item(true, true)]
    state.search = { sel: 'p-1', show: 'today' }
    renderPage()
    const card = within(screen.getByRole('complementary'))
    expect(card.getByText('A refund of NPR 2,000 waits for your approval')).toBeTruthy()
    expect(card.getByText('Reason: Paid twice')).toBeTruthy()
    expect(card.queryByRole('button', { name: 'Refund' })).toBeNull()
    expect(card.queryByRole('button', { name: 'Void receipt' })).toBeNull()
    fireEvent.click(card.getByRole('button', { name: 'Approve refund' }))
    await waitFor(() => expect(state.decide).toHaveBeenCalledWith({ item: state.approvals[0], action: 'approve' }))
    await waitFor(() => expect(state.toast).toHaveBeenCalledWith('Refund of NPR 2,000 approved'))
  })

  it('declines a waiting ask only with a reason', async () => {
    state.waiting = [ASK]
    state.approvals = [item(true, true)]
    state.search = { sel: 'p-1' }
    renderPage()
    const card = within(screen.getByRole('complementary'))
    fireEvent.click(card.getByRole('button', { name: 'Decline' }))
    const confirm = card.getByRole('button', { name: 'Decline refund' })
    expect((confirm as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(card.getByLabelText('Why decline it?'), { target: { value: 'Not paid twice' } })
    fireEvent.click(confirm)
    await waitFor(() => expect(state.decide).toHaveBeenCalledWith({ item: state.approvals[0], action: 'decline', reason: 'Not paid twice' }))
  })

  it('shows a waiting ask read-only when the server says the viewer may not decide it', () => {
    state.waiting = [ASK]
    state.approvals = [item(false, false)]
    state.search = { sel: 'p-1' }
    renderPage()
    const card = within(screen.getByRole('complementary'))
    expect(card.getByText('A refund of NPR 2,000 waits for approval')).toBeTruthy()
    expect(card.queryByRole('button', { name: 'Approve refund' })).toBeNull()
    expect(card.queryByRole('button', { name: 'Decline' })).toBeNull()
  })

  it('shows a vice principal, who only proposes, that the ask waits for the principal', () => {
    state.approver = false
    state.waiting = [ASK]
    state.search = { sel: 'p-1' }
    renderPage()
    const card = within(screen.getByRole('complementary'))
    expect(card.getByRole('status').textContent).toBe('A refund of NPR 2,000 waits for the principal. Hand nothing back until it is approved.')
    expect(state.decide).not.toHaveBeenCalled()
  })

  it('reads a reversal on a phone as what happened and the day', () => {
    setPhone()
    renderPage()
    expect(screen.getByText(/^Refunded · \d+ \S+$/)).toBeTruthy()
  })
})
