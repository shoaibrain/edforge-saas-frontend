/**
 * The agreement page reads its payments by student (#630): one payment-list
 * search per billed child, by student number, never the school's whole list;
 * it keeps only the payments on this agreement's invoices, and says when the
 * read failed or a child could not be looked up.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

const STUDENTS = [
  { studentId: 'stu-a', name: 'Asha Rai', studentNumber: 'STU-0008', resolved: true, progress: { allocation: 12000, billed: 12000, paid: 12000, outstanding: 0, notYetBilled: 0, invoiceCount: 1 } },
  { studentId: 'stu-b', name: 'Binod Rai', studentNumber: 'STU-0065', resolved: true, progress: { allocation: 8000, billed: 8000, paid: 5000, outstanding: 3000, notYetBilled: 0, invoiceCount: 1 } },
]
const INVOICES = [
  { invoiceId: 'inv-a', invoiceNumber: 'INV-0151', studentId: 'stu-a', status: 'paid', amount: 12000, issuedDate: '2026-09-06', amountDue: 0, agreementShare: 12000 },
  { invoiceId: 'inv-b', invoiceNumber: 'INV-0153', studentId: 'stu-b', status: 'partially_paid', amount: 8000, issuedDate: '2026-09-06', amountDue: 3000, agreementShare: 8000 },
]
const ACTIVE = {
  id: 'agr-1', title: 'Rai siblings', status: 'active', version: 1, termsVersion: 1, schoolId: 'school-1',
  payer: { name: 'Payer' }, agreementType: 'fixed_total', studentIds: ['stu-a', 'stu-b'], coveredFeeTypes: ['tuition'],
  terms: { agreementType: 'fixed_total', totalAmount: 20000, allocation: [{ studentId: 'stu-a', amount: 12000 }, { studentId: 'stu-b', amount: 8000 }] },
  billingFrequency: 'annual', currency: 'NPR', effectiveFrom: '2026-09-01', effectiveTo: '2027-06-30',
  statusHistory: [], createdBy: 'u', createdAt: '2026-09-06T00:00:00Z', agreementChainId: 'agr-1',
  students: STUDENTS, relatedInvoices: INVOICES, auditTrail: [],
}
const payment = (id: string, invoiceId: string, amount: number, receiptNumber: string) => ({
  id, receiptNumber, amount, gateway: 'cash', status: 'completed', paidAt: '2026-09-10T05:00:00Z', createdAt: '2026-09-10T05:00:00Z', invoiceId,
})

const h = vi.hoisted(() => ({ apiGet: vi.fn(), agreement: {} as Record<string, unknown> }))

vi.mock('@edforge/api-client', () => ({ apiGet: (...a: unknown[]) => h.apiGet(...a), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn(), apiPut: vi.fn(), api: { get: vi.fn() } }))
vi.mock('@edforge/finance-services', async (importOriginal) => ({
  ...(await importOriginal<typeof FinanceServices>()),
  useContactReach: () => ({ known: true, mayReach: () => true }),
  useStudentFamily: () => ({ data: undefined }),
  useAgreement: () => ({ data: h.agreement, isLoading: false, isPending: false, error: null, refetch: vi.fn() }),
  useAgreementVersions: () => ({ data: [] }),
  useActivateAgreement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelAgreement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useEndAgreement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useFeeStructures: () => ({ data: [] }),
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }] }),
}))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['admin'], useFinanceFlag: () => false, useIsTenantAdmin: () => true, usePermission: () => true }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-16' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({ agreementId: 'agr-1' }),
  Link: ({ children, to, params }: { children: ReactNode; to: string; params?: Record<string, string> }) => (
    <a href={Object.entries(params ?? {}).reduce((p, [k, v]) => p.replace(`$${k}`, v), to)}>{children}</a>
  ),
}))
vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
  motion: { div: ({ children, ...rest }: { children: ReactNode }) => <div {...rest}>{children}</div> },
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && Object.keys(o).length ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

import AgreementDetailPage from '../$agreementId'

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AgreementDetailPage />
    </QueryClientProvider>,
  )
const paymentCalls = () => h.apiGet.mock.calls.filter((c) => String(c[0]).endsWith('/payments'))

beforeEach(() => {
  h.agreement = { ...ACTIVE }
  h.apiGet.mockReset()
})
afterEach(cleanup)

describe('Agreement page — payments read by student', () => {
  it('searches by each billed child’s number, never reads the school’s whole list, and keeps only this agreement’s payments', async () => {
    h.apiGet.mockImplementation((url: string, params?: { search?: string }) => {
      if (!url.endsWith('/payments')) return Promise.resolve({ items: [], hasMore: false })
      if (params?.search === 'STU-0008') return Promise.resolve({ items: [payment('p-a', 'inv-a', 12000, 'RCP-0001'), payment('p-other', 'inv-z', 900, 'RCP-0002')], hasMore: false })
      return Promise.resolve({ items: [payment('p-b', 'inv-b', 5000, 'RCP-0003')], hasMore: false })
    })
    renderPage()
    const card = (await screen.findByText('RCP-0001')).closest('section')!
    expect(within(card).getByText('RCP-0003')).toBeInTheDocument()
    expect(within(card).queryByText('RCP-0002')).toBeNull()
    expect(paymentCalls()).toEqual([
      ['/finance/schools/school-1/payments', { search: 'STU-0008', limit: 200 }],
      ['/finance/schools/school-1/payments', { search: 'STU-0065', limit: 200 }],
    ])
    expect(paymentCalls().every((c) => typeof (c[1] as { search?: string }).search === 'string')).toBe(true)
  })

  it('falls back to the name, and says when a child cannot be looked up', async () => {
    h.agreement = { ...ACTIVE, students: [{ ...STUDENTS[0], studentNumber: undefined }, { studentId: 'stu-b', resolved: false }] }
    h.apiGet.mockResolvedValue({ items: [], hasMore: false })
    renderPage()
    expect(await screen.findByText('agreementPage.payments.missing:{"count":1}')).toBeInTheDocument()
    expect(paymentCalls()).toEqual([['/finance/schools/school-1/payments', { search: 'Asha Rai', limit: 200 }]])
  })

  it('a failed read says so and Try again reads again', async () => {
    h.apiGet.mockRejectedValueOnce({ response: { status: 500 } }).mockRejectedValueOnce({ response: { status: 500 } })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'agreementPage.payments.retry' }))
    h.apiGet.mockResolvedValue({ items: [], hasMore: false })
    expect(await screen.findByText('agreementPage.payments.none')).toBeInTheDocument()
  })

  it('an agreement that priced no invoice reads no payments', () => {
    h.agreement = { ...ACTIVE, relatedInvoices: [] }
    renderPage()
    expect(paymentCalls()).toHaveLength(0)
  })
})
