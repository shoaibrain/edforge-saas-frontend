/**
 * FIN-AG.16: covered students by name with links, "Unknown student" for an
 * unresolved id, related invoices, the audit trail, and Terms v{n} in place
 * of the concurrency version. Without the extras the page renders as before.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

const BASE = {
  id: 'agr-1',
  title: 'Sharma family',
  status: 'active',
  version: 5,
  termsVersion: 2,
  schoolId: 'school-1',
  payer: { name: 'Ram Sharma' },
  agreementType: 'fixed_total',
  studentIds: ['stu-1', 'stu-2'],
  coveredFeeTypes: ['tuition'],
  terms: {
    agreementType: 'fixed_total',
    totalAmount: 2000,
    allocation: [
      { studentId: 'stu-1', amount: 1200 },
      { studentId: 'stu-2', amount: 800 },
    ],
  },
  billingFrequency: 'monthly',
  currency: 'NPR',
  effectiveFrom: '2026-09-01',
  effectiveTo: '2027-06-30',
  statusHistory: [],
  createdBy: 'u-1',
  createdAt: '2026-08-01T00:00:00Z',
}

const h = vi.hoisted(() => ({ agreement: {} as Record<string, unknown> }))

vi.mock('@edforge/finance-services', () => ({
  useContactReach: () => ({ known: true, mayReach: () => true }),
  useStudentFamily: () => ({ data: undefined }),
  useAgreement: () => ({ data: h.agreement, isLoading: false, isPending: false, error: null, refetch: vi.fn() }),
  useAgreementVersions: () => ({ data: [] }),
  useActivateAgreement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelAgreement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useEndAgreement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useFeeStructures: () => ({ data: [] }),
  usePaymentsOfStudents: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }] }),
}))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['admin'], useFinanceFlag: () => false, useIsTenantAdmin: () => true, usePermission: () => true }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({ agreementId: 'agr-1' }),
  Link: ({ children, to, params, search }: { children: React.ReactNode; to: string; params?: Record<string, string>; search?: Record<string, string> }) => {
    let href = to
    for (const [k, v] of Object.entries(params ?? {})) href = href.replace(`$${k}`, v)
    if (search) href += `?${new URLSearchParams(search)}`
    return <a href={href}>{children}</a>
  },
}))
vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: { div: ({ children }: { children: React.ReactNode }) => <div>{children}</div> },
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o && o.version !== undefined ? `${k}|${o.version}` : k),
    i18n: { language: 'en' },
  }),
}))

import AgreementDetailPage from '../$agreementId'

afterEach(() => {
  cleanup()
  h.agreement = {}
})

describe('Agreement detail — FIN-AG.16', () => {
  it('without the extras, shows no invoice, audit or unknown-student content', () => {
    h.agreement = { ...BASE }
    render(<AgreementDetailPage />)
    expect(screen.queryByText('agreement.detail.relatedInvoices')).not.toBeInTheDocument()
    expect(screen.queryByText('agreement.detail.auditTrail')).not.toBeInTheDocument()
    expect(screen.queryByText('agreement.detail.unknownStudent')).not.toBeInTheDocument()
  })

  it('shows Terms v{n} and not the concurrency version', () => {
    h.agreement = { ...BASE }
    render(<AgreementDetailPage />)
    expect(screen.getByText('agreementPage.version|2')).toBeInTheDocument()
    expect(screen.queryByText('agreement.version|5')).not.toBeInTheDocument()
  })

  it('names resolved students with a link to the account, and never invents a name', () => {
    h.agreement = {
      ...BASE,
      students: [
        { studentId: 'stu-1', name: 'Sita Sharma', studentNumber: 'S-001', gradeLevel: '5', resolved: true },
        { studentId: 'stu-2', resolved: false },
      ],
    }
    render(<AgreementDetailPage />)
    expect(screen.getByRole('link', { name: 'Sita Sharma' })).toHaveAttribute('href', '/accounts/stu-1')
    expect(screen.getByText(/S-001/)).toBeInTheDocument()
    expect(screen.getByText('agreement.detail.unknownStudent')).toBeInTheDocument()
    const accountLinks = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/accounts/'))
    expect(accountLinks.map((a) => a.getAttribute('href'))).toEqual(['/accounts/stu-1'])
    expect(screen.getByRole('link', { name: /agreement\.page\.students\.profile/ })).toHaveAttribute('href', '/academics/students/stu-1')
  })

  it('lists related invoices with links', () => {
    h.agreement = {
      ...BASE,
      relatedInvoices: [
        { invoiceId: 'inv-1', invoiceNumber: 'INV-0001', status: 'issued', amount: 1200, issuedDate: '2026-09-02' },
      ],
    }
    render(<AgreementDetailPage />)
    expect(screen.getByText('agreement.detail.relatedInvoices')).toBeInTheDocument()
    const links = screen.getAllByRole('link', { name: 'INV-0001' })
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) expect(link).toHaveAttribute('href', '/invoices/inv-1')
  })

  it('shows the audit trail', () => {
    h.agreement = {
      ...BASE,
      auditTrail: [
        { action: 'finance.agreement.activated', actor: 'Admin User', at: '2026-09-01T04:00:00Z', termsHash: 'abcdef0123456789' },
        { action: 'finance.agreement.created', actor: 'Clerk', at: '2026-08-01T04:00:00Z', reason: 'New family' },
      ],
    }
    render(<AgreementDetailPage />)
    expect(screen.getByText('agreement.page.history.title')).toBeInTheDocument()
    expect(screen.getByText('agreement.detail.auditAction.activated')).toBeInTheDocument()
    expect(screen.getByText('agreement.detail.auditAction.created')).toBeInTheDocument()
    expect(screen.getByText('“New family”')).toBeInTheDocument()
  })

  it('labels in-place edits and fee overrides', () => {
    h.agreement = {
      ...BASE,
      auditTrail: [
        { action: 'updated', actor: 'Clerk', at: '2026-09-03T04:00:00Z', termsHash: 'abcdef0123456789' },
        { action: 'overridden', actor: 'Clerk', at: '2026-09-04T04:00:00Z', termsHash: 'abcdef0123456789' },
      ],
    }
    render(<AgreementDetailPage />)
    expect(screen.getByText('agreement.detail.auditAction.updated')).toBeInTheDocument()
    expect(screen.getByText('agreement.detail.auditAction.overridden')).toBeInTheDocument()
  })

  it('links to the invoice list filtered by the agreement chain', () => {
    h.agreement = {
      ...BASE,
      agreementChainId: 'chain-1',
      relatedInvoices: [{ invoiceId: 'inv-1', invoiceNumber: 'INV-0001', status: 'issued', amount: 1200, issuedDate: '2026-09-02' }],
    }
    render(<AgreementDetailPage />)
    expect(screen.getByRole('link', { name: 'agreement.detail.viewInvoices' })).toHaveAttribute(
      'href',
      '/invoices?agreementChainId=chain-1&agreementTitle=Sharma+family',
    )
  })

  it('offers no invoice-list link when nothing is billed yet', () => {
    h.agreement = { ...BASE, agreementChainId: 'chain-1', relatedInvoices: [] }
    render(<AgreementDetailPage />)
    expect(screen.queryByRole('link', { name: 'agreement.detail.viewInvoices' })).not.toBeInTheDocument()
  })

  it('offers no invoice-list link without the chain id', () => {
    h.agreement = { ...BASE, relatedInvoices: [] }
    render(<AgreementDetailPage />)
    expect(screen.queryByRole('link', { name: 'agreement.detail.viewInvoices' })).not.toBeInTheDocument()
  })
})
