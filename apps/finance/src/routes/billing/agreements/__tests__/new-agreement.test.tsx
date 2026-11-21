/**
 * New agreement: a page started from an agreement takes its children and fees;
 * a term chip and a family total build today's CreateAgreementDto (the
 * allocation adds up to the total, split like standard); Approve and start
 * creates then activates, and only a TenantAdmin sees it.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Page from '../create'

const CreateAgreementPage = () => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <Page />
  </QueryClientProvider>
)

const h = vi.hoisted(() => ({
  create: vi.fn(),
  activate: vi.fn(),
  navigate: vi.fn(),
  admin: true,
  search: { from: 'agr-0' } as Record<string, string>,
}))

const SOURCE = {
  id: 'agr-0', title: 'Old', status: 'cancelled', version: 1, studentIds: ['a', 'b'],
  payer: { name: 'Santosh Chaudhary', phone: '9800000000' }, agreementType: 'fixed_total', coveredFeeTypes: ['exam', 'transport'],
  students: [
    { studentId: 'a', name: 'Aadesh Chaudhary', gradeLevel: '3', resolved: true },
    { studentId: 'b', name: 'Aashik Chaudhary', gradeLevel: '2', resolved: true },
  ],
}
const STRUCTURES = [
  { id: 'ex', feeType: 'exam', name: 'Examination', amount: 2000, frequency: 'quarterly', isActive: true, gradeLevels: [] },
  { id: 'tr3', feeType: 'transport', name: 'Transport', amount: 900, frequency: 'monthly', isActive: true, gradeLevels: ['3'] },
  { id: 'tr2', feeType: 'transport', name: 'Transport', amount: 600, frequency: 'monthly', isActive: true, gradeLevels: ['2'] },
  { id: 'tu', feeType: 'tuition', name: 'Tuition', amount: 5000, frequency: 'monthly', isActive: true, gradeLevels: [], taxRate: 13 },
]

vi.mock('@edforge/finance-services', () => ({
  agreementKeys: { studentSummary: (s: string, id: string) => ['sum', s, id] },
  getStudentAgreementSummary: async () => ({ items: [] }),
  useCreateAgreement: () => ({ mutateAsync: h.create, isPending: false }),
  useActivateAgreement: () => ({ mutateAsync: h.activate, isPending: false }),
  useAgreement: () => ({ data: SOURCE }),
  useCurrentAcademicYear: () => ({ data: { yearId: 'y', name: '2083', startDate: '2026-04-14', endDate: '2027-04-13' } }),
  useFeeStructures: () => ({ data: STRUCTURES }),
  useGradingPeriods: () => ({ data: [] }),
  useStudentFamily: () => ({ data: { family: null, siblings: [] } }),
  useSchoolFamilies: () => ({ data: [] }),
  useGradeCounts: () => ({ data: [] }),
  useFamiliesMembers: () => [],
  useEnrolledStudents: () => ({ data: [], isLoading: false }),
  useSearchStudents: () => ({ data: [], isFetching: false }),
}))
vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => h.admin, usePermission: () => true }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-21' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', locale: 'en-US', dateFormat: 'YYYY-MM-DD' }),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => h.search,
  Link: ({ children, className }: { children: React.ReactNode; className?: string }) => <a className={className}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  h.create.mockReset().mockResolvedValue({ id: 'agr-new', version: 1 })
  h.activate.mockReset().mockResolvedValue({})
  h.navigate.mockReset()
  h.admin = true
})
afterEach(cleanup)

async function fillAndPick() {
  render(<CreateAgreementPage />)
  await screen.findAllByText('Aashik Chaudhary')
  fireEvent.click(screen.getByRole('radio', { name: /agreementNew\.term\.year/ }))
  fireEvent.change(screen.getByLabelText(/agreementNew\.price\.total/), { target: { value: '20000' } })
}

describe('New agreement', () => {
  it('saves a draft with today\'s request: children, payer, fees, term and a total split like standard', async () => {
    await fillAndPick()
    fireEvent.click(screen.getByRole('button', { name: 'agreementNew.side.draft' }))
    await waitFor(() => expect(h.create).toHaveBeenCalledTimes(1))
    const dto = h.create.mock.calls[0][0]
    expect(dto).toMatchObject({
      title: 'Chaudhary siblings 2083',
      payer: { name: 'Santosh Chaudhary', phone: '9800000000' },
      studentIds: ['a', 'b'],
      agreementType: 'fixed_total',
      coveredFeeTypes: ['exam', 'transport'],
      effectiveFrom: '2026-04-14',
      effectiveTo: '2027-04-13',
      currency: 'NPR',
    })
    const shares = dto.terms.allocation.map((x: { amount: number }) => x.amount)
    expect(shares.reduce((a: number, b: number) => a + b, 0)).toBeCloseTo(20000, 2)
    expect(shares[0]).toBeGreaterThan(shares[1])
    expect(h.activate).not.toHaveBeenCalled()
    expect(h.navigate).toHaveBeenCalledWith({ to: '/agreements/$agreementId', params: { agreementId: 'agr-new' } })
  })

  it('Approve and start creates, then activates the new version', async () => {
    await fillAndPick()
    fireEvent.click(screen.getByRole('button', { name: 'agreementNew.side.approve' }))
    await waitFor(() => expect(h.activate).toHaveBeenCalledWith({ agreementId: 'agr-new', data: { version: 1 } }))
  })

  it('offers Approve and start only to a TenantAdmin', async () => {
    h.admin = false
    render(<CreateAgreementPage />)
    await screen.findAllByText('Aashik Chaudhary')
    expect(screen.queryByRole('button', { name: 'agreementNew.side.approve' })).not.toBeInTheDocument()
    expect(screen.getByText('agreementNew.side.officeNote')).toBeInTheDocument()
  })

  it('disables Tuition, which a fee structure taxes, with the reason', async () => {
    h.search = {}
    render(<CreateAgreementPage />)
    const tuition = screen.getByRole('checkbox', { name: /feeStructure\.types\.tuition/ })
    expect(tuition).toHaveAttribute('aria-disabled', 'true')
    expect(tuition).toHaveTextContent('agreementNew.fees.taxed')
    h.search = { from: 'agr-0' }
  })
})
