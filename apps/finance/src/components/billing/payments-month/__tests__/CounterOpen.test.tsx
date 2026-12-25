/**
 * Payments before the first payment (FS-11, payments.html `empty`): the
 * counter is open, a field to find who pays, and today's promised families,
 * each a link to take that payment.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { StudentAccount } from '@edforge/types'

const navigate = vi.fn()
const accounts = vi.hoisted(() => ({ items: [] as Partial<StudentAccount>[] }))
const who = vi.hoisted(() => ({ personas: ['accountant'], mayCreate: true }))

vi.mock('@edforge/abac', () => ({ usePersonas: () => who.personas, usePermission: () => who.mayCreate }))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))
const families = vi.hoisted(() => ({ read: { data: [] as unknown[] | undefined, isError: false, refetch: vi.fn() } }))
vi.mock('@edforge/finance-services', () => ({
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
  who.personas = ['accountant']
  who.mayCreate = true
})

describe('CounterOpen', () => {
  it('says the families could not be read, and reads them again when asked', () => {
    const ok = families.read
    families.read = { data: undefined, isError: true, refetch: vi.fn() }
    render(<CounterOpen schoolId="s1" today={TODAY} money={(n) => `NPR ${n}`} />)
    expect(screen.getByRole('alert').textContent).toContain('bill.who.familiesFailed')
    fireEvent.click(screen.getByRole('button', { name: 'bill.who.retry' }))
    expect(families.read.refetch).toHaveBeenCalled()
    families.read = ok
  })

  it('says the counter is open, with the field to find who is paying, and no list when nobody promised today', () => {
    render(<CounterOpen schoolId="s1" today={TODAY} money={(n) => `NPR ${n}`} />)
    expect(screen.getByRole('heading', { name: 'paymentsMonth.counterOpen.title' })).toBeInTheDocument()
    expect(screen.getByText('paymentsMonth.counterOpen.noneYet')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'paymentsMonth.counterOpen.find' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'paymentsMonth.counterOpen.expected' })).not.toBeInTheDocument()
  })

  it('lists the families who promised to pay today, each opening the counter on that student', () => {
    accounts.items = [
      account('st-1', 'Avery Brooks', { id: 'p1', amount: 2000, promisedDate: TODAY, state: 'pending' }),
      account('st-2', 'Jordan Ellis', { id: 'p2', amount: 7200, promisedDate: '2026-12-20', state: 'pending' }),
      account('st-3', 'Casey Morgan', { id: 'p3', amount: 3950, promisedDate: TODAY, state: 'kept' }),
      account('st-4', 'Riley Parker', { id: 'p4', amount: 1500, promisedDate: TODAY, state: 'broken' }),
      account('st-5', 'Morgan Reed'),
    ]
    render(<CounterOpen schoolId="s1" today={TODAY} money={(n) => `NPR ${n}`} />)
    expect(screen.getByText(/counterOpen\.expectedCount \{"count":1,"n":"paymentsMonth\.counterOpen\.countWords\.1"\}/)).toBeInTheDocument()
    const list = screen.getByRole('region', { name: 'paymentsMonth.counterOpen.expected' })
    const row = within(list).getByRole('link')
    expect(row).toHaveTextContent('Avery Brooks')
    expect(row).toHaveTextContent('paymentsMonth.counterOpen.take {"amount":"NPR 2000"}')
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
    render(<CounterOpen schoolId="s1" today={TODAY} money={(n) => `NPR ${n}`} />)
    expect(screen.getByText(/counterOpen\.expectedCount \{"count":3,"n":"paymentsMonth\.counterOpen\.countWords\.3"\}/)).toBeInTheDocument()
    const rows = within(screen.getByRole('region', { name: 'paymentsMonth.counterOpen.expected' })).getAllByRole('link')
    expect(rows[0]).toHaveTextContent('paymentsMonth.counterOpen.promised {"amount":"NPR 2000"}')
    expect(rows[1]).toHaveTextContent('paymentsMonth.counterOpen.promisedFull {"amount":"NPR 7200"}')
  })

  it.each([
    ['the vice principal', ['vice-principal'], false],
    ['someone whose own permission to take money is withdrawn', ['accountant'], false],
  ])('offers %s no way to take a payment', (_who, personas, mayCreate) => {
    who.personas = personas
    who.mayCreate = mayCreate
    accounts.items = [account('st-1', 'Avery Brooks', { id: 'p1', amount: 2000, promisedDate: TODAY, state: 'pending' })]
    render(<CounterOpen schoolId="s1" today={TODAY} money={(n) => `NPR ${n}`} />)
    expect(screen.getByText('paymentsMonth.counterOpen.noneYet')).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
