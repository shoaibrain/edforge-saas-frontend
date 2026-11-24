/**
 * G7 pieces of the account page: the repeats warning links to Review repeats
 * for this child; the family card links each sibling's account; previous dues
 * refuse a lowering by someone who is not an approver and ask for a note
 * when the account already has history.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import type { FamilySummaryResponse, StudentAccount } from '@edforge/types'
import { AccountRepeats } from '../AccountRepeats'
import { AccountFamily } from '../AccountFamily'
import { PreviousDuesDialog } from '../PreviousDuesDialog'

const h = vi.hoisted(() => ({ approver: true, save: vi.fn() }))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => h.approver }))
vi.mock('@edforge/finance-services', () => ({ useSetOpeningBalance: () => ({ mutateAsync: h.save, isPending: false }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search }: { children: React.ReactNode; to: string; params?: Record<string, string>; search?: Record<string, string> }) => {
    let href = to
    for (const [k, v] of Object.entries(params ?? {})) href = href.replace(`$${k}`, v)
    if (search) href += `?${new URLSearchParams(search)}`
    return <a href={href}>{children}</a>
  },
}))

beforeEach(() => {
  h.approver = true
  h.save.mockReset().mockResolvedValue({})
})
afterEach(cleanup)
const money = (n: number) => n.toLocaleString('en-US')

describe('AccountRepeats', () => {
  it('names the fees and links to Review repeats for this child, not the same-fee flag on Invoices', () => {
    render(<AccountRepeats repeats={{ fees: [{ name: 'Admission Fee' }] as never, count: 4, owed: 73200, invoiceIds: ['a', 'b'] }} studentId="stu-1" name="Aahil Ansari" money={money} />)
    expect(screen.getByText(/accountPage\.repeats\.title/)).toHaveTextContent('Admission Fee')
    expect(screen.getByRole('link')).toHaveAttribute('href', '/invoices/repeats?studentId=stu-1&studentName=Aahil+Ansari')
  })

  it('says nothing when no fee was billed twice', () => {
    const { container } = render(<AccountRepeats repeats={{ fees: [], count: 0, owed: 0, invoiceIds: [] }} studentId="stu-1" name="x" money={money} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('AccountFamily', () => {
  it('links each brother or sister to their account and marks this one', () => {
    const summary: FamilySummaryResponse = {
      familyId: 'f', familyName: 'Khatun', totals: { balance: 62188.87, openAmountDue: 62188.87 },
      members: [
        { studentId: 'aafrin', studentName: 'Aafrin Khatun', balance: 4800, totalPaid: 0, lastPaymentDate: null, openInvoiceCount: 1, openAmountDue: 4800 },
        { studentId: 'aaisha', studentName: 'Aaisha Khatun', balance: 57388.87, totalPaid: 4000, lastPaymentDate: null, openInvoiceCount: 2, openAmountDue: 57388.87 },
      ],
    }
    render(<AccountFamily summary={summary} studentId="aafrin" money={money} />)
    expect(screen.getByRole('link', { name: 'Aaisha Khatun' })).toHaveAttribute('href', '/accounts/aaisha')
    expect(screen.queryByRole('link', { name: 'Aafrin Khatun' })).not.toBeInTheDocument()
  })
})

describe('PreviousDuesDialog', () => {
  const account = { id: 'acc', studentId: 's', openingBalance: 9000, openingBalanceAsOf: '2026-04-14' } as StudentAccount
  const open = () => render(<PreviousDuesDialog account={account} schoolId="sch" today="2026-11-21" money={money} onClose={vi.fn()} />)

  it('refuses a lowering by someone who is not a principal or an admin', () => {
    h.approver = false
    open()
    fireEvent.change(screen.getByLabelText(/accountPage\.dues\.amount/), { target: { value: '5000' } })
    fireEvent.click(screen.getByRole('button', { name: 'accountPage.dues.save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('accountPage.dues.approverOnly')
    expect(h.save).not.toHaveBeenCalled()
  })

  it('asks for a note when the account already has history, then confirms with it', async () => {
    h.save.mockRejectedValueOnce({ response: { data: { code: 'OPENING_BALANCE_HAS_HISTORY' } } })
    open()
    fireEvent.change(screen.getByLabelText(/accountPage\.dues\.amount/), { target: { value: '12000' } })
    fireEvent.click(screen.getByRole('button', { name: 'accountPage.dues.save' }))
    await screen.findByText('accountPage.dues.history')
    fireEvent.change(screen.getByLabelText(/accountPage\.dues\.note/), { target: { value: 'From the old ledger' } })
    fireEvent.click(screen.getByRole('button', { name: 'accountPage.dues.confirm' }))
    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(2))
    expect(h.save.mock.calls[1][0].payload).toEqual({ amount: 12000, asOf: '2026-04-14', note: 'From the old ledger', confirmExistingHistory: true })
  })
})
