/**
 * Change terms: a new price for the part still to bill sends today's PATCH
 * (version and terms together, billed parts kept); someone who is not an
 * admin gets "Ask to approve", which waits on the backend; an ended
 * agreement can't change.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import Page from '../$agreementId.change'

const h = vi.hoisted(() => ({ update: vi.fn(), navigate: vi.fn(), admin: true, agreement: {} as Record<string, unknown>, personas: undefined as string[] | undefined }))
const ACTIVE = {
  id: 'agr-1', title: 'Thapa family 2083', status: 'active', version: 1, effectiveFrom: '2026-04-14', effectiveTo: '2027-04-13',
  payer: { name: 'Ramesh Thapa' }, studentIds: ['sita', 'anu'], coveredFeeTypes: ['transport'],
  terms: { agreementType: 'fixed_total', totalAmount: 100000, allocation: [{ studentId: 'sita', amount: 50000 }, { studentId: 'anu', amount: 50000 }] },
  students: [
    { studentId: 'sita', name: 'Sita Thapa', gradeLevel: '5', resolved: true, progress: { allocation: 50000, billed: 30000, paid: 30000, outstanding: 0, notYetBilled: 20000, invoiceCount: 1 } },
    { studentId: 'anu', name: 'Anu Thapa', gradeLevel: '1', resolved: true, progress: { allocation: 50000, billed: 30000, paid: 30000, outstanding: 0, notYetBilled: 20000, invoiceCount: 1 } },
  ],
  relatedInvoices: [{ invoiceId: 'i1', invoiceNumber: 'INV-1', status: 'paid', amount: 60000, issuedDate: '2026-08-01' }],
}

vi.mock('@edforge/finance-services', () => ({
  useSchoolFamilies: () => ({ data: undefined }),
  useAgreement: () => ({ data: h.agreement, isLoading: false }),
  useFeeStructures: () => ({ data: [] }),
  useUpdateAgreement: () => ({ mutateAsync: h.update, isPending: false }),
  useSearchStudents: () => ({ data: [], isFetching: false }),
  useLoadSchoolFamilies: () => () => {},
}))
vi.mock('@edforge/abac', () => ({ usePermission: () => true, usePersonas: () => h.personas ?? ['admin'], useIsTenantAdmin: () => h.admin }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-12-16' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu' }) }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useParams: () => ({ agreementId: 'agr-1' }),
  Link: ({ children, className }: { children: React.ReactNode; className?: string }) => <a className={className}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  h.update.mockReset().mockResolvedValue({ id: 'agr-2' })
  h.navigate.mockReset()
  h.admin = true
  h.agreement = ACTIVE
  h.personas = undefined
})
afterEach(cleanup)

function change() {
  render(<Page />)
  fireEvent.change(screen.getByLabelText('agreementChange.what.rest'), { target: { value: '30000' } })
  fireEvent.change(screen.getByLabelText(/agreementChange\.why\.title/), { target: { value: 'Anu left the hostel' } })
}

describe('Change terms', () => {
  it('is closed to the vice principal, who has no money job', () => {
    h.personas = ['vice-principal']
    render(<Page />)
    expect(screen.queryByRole('button', { name: /agreementChange\.approve/ })).toBeNull()
    expect(screen.queryByLabelText('agreementChange.what.rest')).toBeNull()
  })

  it('approves version 2 with the billed parts kept and the new rest shared', async () => {
    change()
    fireEvent.click(screen.getByRole('button', { name: /agreementChange\.approve/ }))
    await waitFor(() => expect(h.update).toHaveBeenCalledTimes(1))
    expect(h.update.mock.calls[0][0]).toEqual({
      agreementId: 'agr-1',
      data: {
        version: 1,
        agreementType: 'fixed_total',
        terms: { agreementType: 'fixed_total', totalAmount: 90000, allocation: [{ studentId: 'sita', amount: 45000 }, { studentId: 'anu', amount: 45000 }] },
        notes: 'v2: Anu left the hostel',
      },
    })
    expect(h.navigate).toHaveBeenCalledWith({ to: '/agreements/$agreementId', params: { agreementId: 'agr-2' } })
  })

  it('someone who is not an admin asks to approve; nothing is sent yet', async () => {
    h.admin = false
    change()
    fireEvent.click(screen.getByRole('button', { name: 'agreementChange.askApprove' }))
    expect(h.update).not.toHaveBeenCalled()
  })

  it('waits for a change before anything can be sent', () => {
    render(<Page />)
    expect(screen.getByRole('status')).toHaveTextContent('agreementChange.block.unchanged')
  })

  it('an ended agreement says it cannot change', () => {
    h.agreement = { ...ACTIVE, status: 'superseded' }
    render(<Page />)
    expect(screen.getByText('agreementChange.ended')).toBeInTheDocument()
  })
})
