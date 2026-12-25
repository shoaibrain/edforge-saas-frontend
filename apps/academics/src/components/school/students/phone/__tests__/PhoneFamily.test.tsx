/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { resetViewport, setPhone } from '../../../../../../../../test-utils/phone'
import { PhoneFamily } from '../PhoneFamily'

const perms = vi.hoisted(() => ({ students: { create: true, edit: true }, billing: { view: true } }))

vi.mock('@tanstack/react-router', async () => (await import('./router')).routerMock())
vi.mock('@edforge/abac', () => ({ useResourcePermissions: (r: 'students' | 'billing') => perms[r] }))
vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', timezone: 'Asia/Kathmandu' }),
  useSchoolDate: () => ({ today: '2026-12-01', format: (d: string) => d }),
}))
vi.mock('../../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../../hooks/useFamily', () => ({
  useFamilies: () => ({ isLoading: false, data: { items: [{ id: 'f2', name: 'Tamang family', primaryContact: { name: 'Prakash Tamang', phone: '9800000001' } }] } }),
  useFamilyMembers: () => ({ isLoading: false, isError: false, data: { items: [{ studentId: 's1', studentName: 'Bikash Tamang' }, { studentId: 's2', studentName: 'Sunita Tamang' }] } }),
  useStudentFamily: () => ({ isLoading: false, data: undefined }),
}))
const guardians = [
  { guardianId: 'g1', firstName: 'Prakash', lastName: 'Tamang', relationship: 'father', phone: '9800000001', hasPortalAccess: true, isPrimary: true },
  { guardianId: 'g2', firstName: 'Maya', lastName: 'Tamang', relationship: 'mother', hasPortalAccess: false, isPrimary: false },
]
let restrictFor = ''
const seen = (id: string) => (restrictFor === id ? guardians.map((g) => (g.guardianId === 'g1' ? { ...g, contactRestricted: true } : g)) : guardians)
vi.mock('../../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../../services/academics.service')),
  getStudentAtSchool: async (id: string) =>
    id === 's1'
      ? { studentId: 's1', firstName: 'Bikash', lastName: 'Tamang', fullName: 'Bikash Tamang', currentGradeLevel: '5', studentNumber: '007', status: 'active', guardians: seen(id) }
      : { studentId: 's2', firstName: 'Sunita', lastName: 'Tamang', fullName: 'Sunita Tamang', currentGradeLevel: '1', studentNumber: '021', status: 'active', guardians: seen(id) },
}))
vi.mock('@edforge/finance-services', () => ({
  useFamilySummary: () => ({ data: { familyId: 'f2', familyName: 'Tamang family', members: [], totals: { balance: 12500, openAmountDue: 12500 }, agreement: { id: 'a1', title: 'Sibling agreement', status: 'active' } } }),
  useFamilyOpenInvoices: () => ({ data: { openInvoices: [{ invoiceId: 'i1', dueDate: '2026-11-19', amountDue: 12500 }] } }),
}))

const renderFamily = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PhoneFamily familyId="f2" />
    </QueryClientProvider>,
  )

describe('One family on a phone (S4)', () => {
  beforeEach(() => {
    setPhone()
    perms.billing.view = true
  })
  afterEach(() => resetViewport())

  it('shows the children, each guardian once, and what the family owes', async () => {
    renderFamily()
    expect(screen.getByRole('heading', { name: 'Tamang family', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Families' })).toHaveAttribute('href', '/academics/students?tab=families')
    const children = screen.getByRole('region', { name: 'Children' })
    expect(await within(children).findByText('Grade 5 · No. 007')).toBeInTheDocument()
    expect(within(children).getByRole('link', { name: /Sunita Tamang/ })).toHaveAttribute('href', '/academics/students/s2?family=f2')
    expect(screen.getByText('2 children · 2 guardians')).toBeInTheDocument()

    const parents = screen.getByRole('region', { name: 'Guardians' })
    expect(within(parents).getByText('Father · pays the fees · parent app')).toBeInTheDocument()
    expect(within(parents).getByRole('link', { name: 'Call Prakash Tamang' })).toHaveAttribute('href', 'tel:9800000001')
    expect(within(parents).getByText(/no phone on file/)).toBeInTheDocument()
    expect(within(parents).getByRole('link', { name: 'Add phone' })).toHaveAttribute('href', '/academics/students/s1?tab=family')

    const fees = screen.getByRole('region', { name: 'Fees' })
    expect(within(fees).getByText('Sibling agreement')).toBeInTheDocument()
    expect(within(fees).getByText(/owed for 2 children/)).toBeInTheDocument()
    expect(within(fees).getByText('1 invoice late · the oldest by 12 days')).toBeInTheDocument()
    expect(within(fees).getByRole('link', { name: 'Take a payment' })).toHaveAttribute('href', '/finance/payments/record?familyId=f2&studentId=s1')
  })

  it('offers no way to reach a guardian whose contact is restricted for any child', async () => {
    restrictFor = 's2'
    renderFamily()
    const parents = await screen.findByRole('region', { name: 'Guardians' })
    expect(await within(parents).findByText(/restricted/i)).toBeInTheDocument()
    expect(within(parents).getByText('Prakash Tamang')).toBeInTheDocument()
    expect(within(parents).queryByRole('link', { name: /^Call/ })).not.toBeInTheDocument()
    expect(parents).not.toHaveTextContent('9800000001')
    restrictFor = ''
  })

  it('leaves the fees out for someone who cannot see billing', async () => {
    perms.billing.view = false
    renderFamily()
    expect(await screen.findByText('Grade 5 · No. 007')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Fees' })).not.toBeInTheDocument()
  })
})
