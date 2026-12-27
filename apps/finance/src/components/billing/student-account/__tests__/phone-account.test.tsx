/**
 * A student's account on a phone (#717 spec §5.2): the balance and how late,
 * what is owed oldest first, Take a payment, and the bus and other opt-in
 * fees added, changed or stopped from today with a confirm in plain words.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import en from '@edforge/i18n/locales/en/payments.json'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  bulk: vi.fn(),
  end: vi.fn(),
  canEdit: true,
  assignments: [] as unknown[],
  account: null as null | Record<string, unknown>,
  invoices: [] as unknown[],
  feesLoadedFor: [] as string[],
  statement: { data: undefined } as Record<string, unknown>,
  download: vi.fn(),
}))

const fee = (id: string, name: string, amount: number) => ({ id, name, amount, taxRate: 0, taxType: 'none', frequency: 'monthly', feeType: 'transport', isActive: true, assignmentMode: 'opt_in' })
const invoice = (id: string, due: string, owed: number, period: string) => ({
  id, invoiceNumber: id.toUpperCase(), studentId: 'stu-1', schoolId: 's-1', status: 'issued', dueDate: due, amountDue: owed, amountPaid: 0, grandTotal: owed, billingPeriod: period,
  lineItems: [{ description: 'Tuition', total: owed }],
})

vi.mock('@edforge/finance-services', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useStudentAccounts: () => ({ data: h.account ? [h.account] : [], isLoading: false, error: null, refetch: vi.fn() }),
  useStudentInvoiceHistory: () => ({ data: h.invoices, isLoading: false, isError: false, isSuccess: true, refetch: vi.fn() }),
  useStudentFeeAssignments: () => ({ data: h.assignments, isLoading: false, isError: false }),
  useFeeStructures: (schoolId: string) => (h.feesLoadedFor.push(schoolId), { data: schoolId ? [fee('bus-1', 'Bus · Zone 1', 1500), fee('bus-2', 'Bus · Zone 2', 1800)] : [] }),
  useBulkFeeAssignments: () => ({ mutateAsync: h.bulk, isPending: false }),
  useEndFeeAssignment: () => ({ mutateAsync: h.end, isPending: false }),
  useStudentFamily: () => ({ data: { family: null, siblings: [] } }),
  useFamilySummary: () => ({ data: undefined }),
  useCurrentAcademicYear: () => ({ data: null }),
  useAccountStatement: () => h.statement,
  useDownloadStatementPdf: () => ({ mutate: h.download, isPending: false, isError: false }),
}))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['accountant'], usePermission: () => h.canEdit, useFinanceFlag: () => false }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-29' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const plural = typeof options.count === 'number' ? parent[`${leaf}_${options.count === 1 ? 'one' : 'other'}`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

import { PhoneAccount } from '../PhoneAccount'

beforeAll(() => setPhone())
afterAll(() => resetViewport())

beforeEach(() => {
  h.navigate.mockReset()
  h.bulk.mockReset().mockResolvedValue({ action: 'assign', changed: ['stu-1'], unchanged: [], failed: [] })
  h.end.mockReset().mockResolvedValue({})
  h.canEdit = true
  h.assignments = [{ feeStructureId: 'bus-1', studentId: 'stu-1', effectiveFrom: '2026-04-14', status: 'active' }]
  h.account = { id: 'acc-1', studentId: 'stu-1', studentName: 'Asha Thakur', gradeLevel: '5', balance: 12500, lastPaymentDate: null }
  h.invoices = [invoice('inv-a', '2026-09-01', 4000, 'Kartik'), invoice('inv-b', '2099-12-30', 8500, 'Mangsir')]
  h.feesLoadedFor = []
  h.statement = { data: undefined }
  h.download.mockReset()
})

const show = () => render(<PhoneAccount schoolId="s-1" studentId="stu-1" />)

describe('PhoneAccount', () => {
  it('shows the balance with how much is late, what is owed oldest first, and no table', () => {
    show()
    expect(screen.getByRole('heading', { level: 1, name: 'Asha Thakur' })).toBeTruthy()
    expect(screen.getByText('Owes')).toBeTruthy()
    expect(screen.getByText('NPR 12,500')).toBeTruthy()
    expect(screen.getByText(/NPR 4,000 is \d+ days late/)).toBeTruthy()
    const owed = screen.getByRole('region', { name: 'Open bills' })
    const rows = within(owed).getAllByRole('link')
    expect(rows[0]!.textContent).toContain('Kartik')
    expect(rows[1]!.textContent).toContain('Mangsir')
    expect(document.querySelector('table')).toBeNull()
  })

  it('Take a payment opens the counter on this student', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Take NPR 12,500' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/counter', search: { studentId: 'stu-1' }, state: expect.any(Function) })
    expect(h.navigate.mock.lastCall?.[0].state({})).toEqual({ studentName: 'Asha Thakur' })
  })

  it('a paid-up account says so and offers no payment', () => {
    h.account = { ...h.account, balance: 0 }
    h.invoices = []
    show()
    expect(screen.getAllByText('Paid up').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Take NPR 12,500' })).toBeNull()
  })
})

describe('the statement on a phone', () => {
  it('downloads the PDF of the period on screen', () => {
    h.statement = { data: { lines: [], truncated: false, previousBalance: 0, periodFrom: '2026-09-01' } }
    show()
    fireEvent.click(screen.getByRole('button', { name: /Statement/ }))
    expect(h.download).toHaveBeenCalledWith(expect.objectContaining({ schoolId: 's-1', accountId: 'acc-1', studentName: 'Asha Thakur', to: '2026-11-29' }))
  })

  const lines = [{ type: 'invoice', date: '2026-10-10', debit: 4000, credit: 0, balance: 4000, referenceId: 'inv-a', referenceNumber: 'INV-A', description: 'Tuition' }]

  it('a statement cut short warns and shows no balances', () => {
    h.statement = { data: { lines, truncated: true } }
    show()
    expect(screen.getByText(en.studentAccount.ledger.truncated)).toBeTruthy()
    expect(screen.getByRole('region', { name: en.studentAccount.ledger.title })).toBeTruthy()
    expect(screen.queryByText(/Balance after/)).toBeNull()
  })

  it('names a payment by how it was paid, under what was brought forward', () => {
    h.statement = {
      data: {
        periodFrom: '2026-08-01',
        previousBalance: 0,
        lines: [{ entryType: 'payment', date: '2026-10-12', debit: 0, credit: 4000, balance: 0, referenceId: 'pay-1', description: 'Payment R-1104 via Bank transfer · invoice INV-A' }],
      },
    }
    show()
    const rows = within(screen.getByRole('region', { name: en.studentAccount.ledger.title })).getAllByRole('listitem')
    expect(rows[0]!.textContent).toContain('Brought forward')
    expect(rows[1]!.textContent).toContain('Paid by Bank transfer')
    expect(rows[1]!.textContent).toContain('R-1104')
  })

  it('a failed read says so and offers retry', () => {
    const refetch = vi.fn()
    h.statement = { data: undefined, isError: true, refetch }
    show()
    expect(screen.getByRole('alert').textContent).toContain(en.studentAccount.ledger.loadFailed)
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button'))
    expect(refetch).toHaveBeenCalled()
  })
})

describe('optional fees on a phone', () => {
  it('lists the bus with its monthly price', () => {
    show()
    expect(screen.getByText('Bus · Zone 1')).toBeTruthy()
    expect(screen.getByText(/NPR 1,500 a month · Since/)).toBeTruthy()
  })

  it('adds a fee from today after a confirm that says what the next bill carries', async () => {
    h.assignments = []
    show()
    expect(h.feesLoadedFor.every((id) => id === '')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Add an optional fee' }))
    fireEvent.click(await screen.findByRole('radio', { name: /Bus · Zone 2/ }))
    expect(await screen.findByText('Add Bus · Zone 2 from today?')).toBeTruthy()
    expect(screen.getByText('NPR 1,800 a month goes on the next bill.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(h.bulk).toHaveBeenCalledWith({ feeStructureId: 'bus-2', dto: { studentIds: ['stu-1'], action: 'assign', effectiveFrom: '2026-11-29' } }))
  })

  it('stops a fee from its row', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: /Bus · Zone 1/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Stop this fee' }))
    expect(await screen.findByText('Stop Bus · Zone 1 from today?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await waitFor(() => expect(h.end).toHaveBeenCalledWith({ feeStructureId: 'bus-1', studentId: 'stu-1' }))
    expect(h.bulk).not.toHaveBeenCalled()
  })

  it('changes zone: ends the current fee, then assigns the new one from today', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: /Bus · Zone 1/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Change to another' }))
    fireEvent.click(await screen.findByRole('radio', { name: /Bus · Zone 2/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }))
    await waitFor(() => expect(h.bulk).toHaveBeenCalled())
    expect(h.end).toHaveBeenCalledWith({ feeStructureId: 'bus-1', studentId: 'stu-1' })
    expect(h.end.mock.invocationCallOrder[0]!).toBeLessThan(h.bulk.mock.invocationCallOrder[0]!)
  })

  it('someone who may not edit billing sees the fee but cannot change it', () => {
    h.canEdit = false
    show()
    expect(screen.getByText('Bus · Zone 1')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Bus · Zone 1/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add an optional fee' })).toBeNull()
  })
})
