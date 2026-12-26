/**
 * Payments before the first payment (FS-11, payments.html `empty`): the
 * counter is open, a field to find who pays, and today's promised families,
 * each a link to take that payment.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { StudentAccount } from '@edforge/types'

const navigate = vi.fn()
const accounts = vi.hoisted(() => ({ items: [] as Partial<StudentAccount>[], notes: [] as { id: string; text: string }[] }))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))
const families = vi.hoisted(() => ({ read: { data: [] as unknown[] | undefined, isError: false, refetch: vi.fn() } }))
vi.mock('@edforge/finance-services', () => ({
  useCollectionNotes: () => ({ data: accounts.notes }),
  useSchoolFamilies: () => families.read,
  useLoadSchoolFamilies: () => () => {},
  useStudentAccountsInfinite: () => ({ items: accounts.items }),
  useSearchStudents: () => ({ data: [], isFetching: false }),
}))

import { CounterOpen } from '../CounterOpen'

const TODAY = '2026-12-16'
const account = (id: string, name: string, promise?: StudentAccount['promise'], balance = 9000): Partial<StudentAccount> => ({ studentId: id, studentName: name, promise, balance })

afterEach(() => {
  cleanup()
  navigate.mockReset()
  accounts.items = []
  accounts.notes = []
})

describe('CounterOpen', () => {
  it('says the families could not be read, and reads them again when asked', () => {
    const ok = families.read
    families.read = { data: undefined, isError: true, refetch: vi.fn() }
    render(<CounterOpen schoolId="s1" today={TODAY} money={(n) => `NPR ${n}`} canTake />)
    expect(screen.getByRole('alert').textContent).toContain('bill.who.familiesFailed')
    fireEvent.click(screen.getByRole('button', { name: 'bill.who.retry' }))
    expect(families.read.refetch).toHaveBeenCalled()
    families.read = ok
  })

  it('says the counter is open, with the field to find who is paying, and no list when nobody promised today', () => {
    render(<CounterOpen schoolId="s1" today={TODAY} money={(n) => `NPR ${n}`} canTake />)
    expect(screen.getByRole('heading', { name: 'paymentsPage.counter.title' })).toBeInTheDocument()
    expect(screen.getByText('paymentsPage.counter.none')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'paymentsPage.counter.find' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'paymentsPage.counter.expected' })).not.toBeInTheDocument()
  })

  it('lists the families who promised to pay today, each opening the counter on that student', () => {
    accounts.items = [
      account('st-1', 'Avery Brooks', { id: 'p1', amount: 2000, promisedDate: TODAY, state: 'pending' }),
      account('st-2', 'Jordan Ellis', { id: 'p2', amount: 7200, promisedDate: '2026-12-20', state: 'pending' }),
      account('st-3', 'Casey Morgan', { id: 'p3', amount: 3950, promisedDate: TODAY, state: 'kept' }),
      account('st-4', 'Riley Parker', { id: 'p4', amount: 1500, promisedDate: TODAY, state: 'broken' }),
      account('st-5', 'Morgan Reed'),
    ]
    render(<CounterOpen schoolId="s1" today={TODAY} money={(n) => `NPR ${n}`} canTake />)
    expect(screen.getByText(/counter\.families \{"count":1,"n":"1"\}/)).toBeInTheDocument()
    const list = screen.getByRole('region', { name: 'paymentsPage.counter.expected' })
    const row = within(list).getByRole('link')
    expect(row).toHaveTextContent('Avery Brooks')
    expect(row).toHaveTextContent('paymentsPage.counter.take {"amount":"NPR 2000"}')
    expect(row).toHaveAttribute('href', '/finance/payments/record?studentId=st-1')
    fireEvent.click(row)
    expect(navigate).toHaveBeenCalledWith({ to: '/payments/record', search: { studentId: 'st-1' } })
  })

  it("counts the families in words up to nine, as the review writes it, and says when a promise covers all that's owed", () => {
    accounts.items = [
      account('st-1', 'Avery Brooks', { id: 'p1', amount: 2000, promisedDate: TODAY, state: 'pending' }),
      account('st-2', 'Jordan Ellis', { id: 'p2', amount: 7200, promisedDate: TODAY, state: 'pending' }, 7200),
      account('st-3', 'Casey Morgan', { id: 'p3', amount: 3950, promisedDate: TODAY, state: 'pending' }),
    ]
    render(<CounterOpen schoolId="s1" today={TODAY} money={(n) => `NPR ${n}`} canTake />)
    expect(screen.getByText(/counter\.families \{"count":3,"n":"paymentsPage\.counter\.words\.3"\}/)).toBeInTheDocument()
    const rows = within(screen.getByRole('region', { name: 'paymentsPage.counter.expected' })).getAllByRole('link')
    expect(rows[0]).toHaveTextContent('paymentsPage.counter.promised {"amount":"NPR 2000"}')
    expect(rows[1]).toHaveTextContent('paymentsPage.counter.promisedFull {"amount":"NPR 7200"}')
  })

  it('shows the words the office wrote down, and gives someone who takes no payments the account instead of the counter', () => {
    accounts.items = [account('st-1', 'Avery Brooks', { id: 'p1', amount: 2000, promisedDate: TODAY, state: 'pending' })]
    accounts.notes = [{ id: 'p1', text: 'Coming in after pickup' }]
    render(<CounterOpen schoolId="s1" today={TODAY} money={(n) => `NPR ${n}`} canTake={false} />)
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    const row = screen.getByRole('link')
    expect(row).toHaveTextContent('Coming in after pickup')
    expect(row).toHaveTextContent('NPR 2000')
    expect(row).toHaveAttribute('href', '/finance/accounts/st-1')
  })
})
