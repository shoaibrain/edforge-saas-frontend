/**
 * The redesigned agreement page: the money band, each student's progress with
 * Record payment on the one who owes, an invoice's other fees, actor names in
 * the history, the two kinds of cancelled agreement, and a cancel dialog that
 * states what cancelling does.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'

const STUDENTS = [
  { studentId: 'stu-a', name: 'Aadesh Chaudhary', studentNumber: 'ARS-2026-00008', gradeLevel: '3', resolved: true, atSchool: true,
    progress: { allocation: 12000, billed: 12000, paid: 12000, outstanding: 0, notYetBilled: 0, invoiceCount: 1 } },
  { studentId: 'stu-b', name: 'Aashik Chaudhary', studentNumber: 'ARS-2026-00065', gradeLevel: '2', resolved: true, atSchool: true,
    progress: { allocation: 8000, billed: 8000, paid: 5000, outstanding: 3000, notYetBilled: 0, invoiceCount: 1 } },
]

const INVOICES = [
  { invoiceId: 'inv-b', invoiceNumber: 'INV-0153', studentId: 'stu-b', status: 'partially_paid', isOverdue: true, amount: 8000,
    issuedDate: '2026-09-06', dueDate: '2026-10-15', amountDue: 3000, agreementShare: 8000 },
  { invoiceId: 'inv-a', invoiceNumber: 'INV-0151', studentId: 'stu-a', status: 'paid', isOverdue: false, amount: 12900,
    issuedDate: '2026-09-06', dueDate: '2026-10-15', amountDue: 0, agreementShare: 12000 },
]

const ACTIVE = {
  id: 'agr-1',
  title: 'Chaudhary siblings',
  status: 'active',
  version: 2,
  termsVersion: 1,
  schoolId: 'school-1',
  payer: { name: 'Santosh Chaudhary', phone: '9800000000' },
  agreementType: 'fixed_total',
  studentIds: ['stu-a', 'stu-b'],
  coveredFeeTypes: ['tuition'],
  terms: { agreementType: 'fixed_total', totalAmount: 20000, allocation: [{ studentId: 'stu-a', amount: 12000 }, { studentId: 'stu-b', amount: 8000 }] },
  billingFrequency: 'annual',
  currency: 'NPR',
  effectiveFrom: '2026-09-01',
  effectiveTo: '2027-06-30',
  approvedBy: 'u-admin',
  statusHistory: [{ from: 'draft', to: 'active', changedAt: '2026-09-06T12:45:05.815Z', changedBy: 'u-admin' }],
  createdBy: 'u-admin',
  createdAt: '2026-09-06T12:44:29.771Z',
  agreementChainId: 'agr-1',
  students: STUDENTS,
  relatedInvoices: INVOICES,
  auditTrail: [],
  actorNames: { 'u-admin': 'Asha Admin' },
}

const h = vi.hoisted(() => ({ agreement: {} as Record<string, unknown>, personas: undefined as string[] | undefined }))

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
vi.mock('@edforge/abac', () => ({ usePersonas: () => (h.personas ?? ['admin']), useFinanceFlag: () => false, useIsTenantAdmin: () => true, usePermission: () => true }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-16' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({ agreementId: 'agr-1' }),
  Link: ({ children, to, params, search, className }: { children: React.ReactNode; to: string; params?: Record<string, string>; search?: Record<string, string>; className?: string }) => {
    let href = to
    for (const [k, v] of Object.entries(params ?? {})) href = href.replace(`$${k}`, v)
    if (search) href += `?${new URLSearchParams(search)}`
    return <a href={href} className={className}>{children}</a>
  },
}))
vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: { div: ({ children, ...rest }: { children: React.ReactNode }) => <div {...rest}>{children}</div> },
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    // "key" alone, or "key:{json of the options}" so a test can see what was interpolated.
    t: (k: string, o?: Record<string, unknown>) => (o && Object.keys(o).length ? `${k}:${JSON.stringify(o)}` : k),
    i18n: { language: 'en' },
  }),
}))

import AgreementDetailPage from '../$agreementId'

afterEach(() => {
  cleanup()
  h.agreement = {}
  h.personas = undefined
  vi.useRealTimers()
})

describe('Agreement page — redesign', () => {
  it('leads with the agreement figures from the students\' progress', () => {
    h.agreement = { ...ACTIVE }
    render(<AgreementDetailPage />)
    const band = screen.getByLabelText('agreementPage.band.label')
    expect(within(band).getByText('agreementPage.band.money')).toBeInTheDocument()
    expect(within(band).getByText(/17,000/)).toBeInTheDocument()
    expect(within(band).getByText(/"percent":85/)).toBeInTheDocument()
    expect(within(band).getByText(/3,000/)).toBeInTheDocument()
  })

  it('offers Take a payment only for the student who owes, and says who is paid in full', () => {
    h.agreement = { ...ACTIVE }
    render(<AgreementDetailPage />)
    expect(screen.getAllByRole('button', { name: /agreementPage\.kids\.take/ })).toHaveLength(1)
    expect(screen.getByText('agreement.page.students.paidInFull')).toBeInTheDocument()
    for (const link of screen.getAllByRole('link', { name: 'Aadesh Chaudhary' })) expect(link).toHaveAttribute('href', '/accounts/stu-a')
  })

  it('offers the vice principal no money action', () => {
    h.agreement = { ...ACTIVE }
    h.personas = ['vice-principal']
    render(<AgreementDetailPage />)
    expect(screen.queryByRole('button', { name: /agreementPage\.kids\.take|agreementPage\.actions\.pay|agreementPage\.actions\.end/ })).toBeNull()
  })

  it.each([ACTIVE, { ...ACTIVE, status: 'draft' }])('offers the vice principal no change, cancel or activate ($status)', (agreement) => {
    h.agreement = agreement
    h.personas = ['vice-principal']
    render(<AgreementDetailPage />)
    expect(screen.queryByRole('link', { name: 'agreementPage.actions.change' })).toBeNull()
    expect(screen.queryByRole('button', { name: /menu\.cancelDraft|actions\.activate/ })).toBeNull()
  })

  it('separates an invoice\'s other fees from the agreement share', () => {
    h.agreement = { ...ACTIVE }
    render(<AgreementDetailPage />)
    expect(screen.getByText(/agreement\.page\.invoices\.otherFees:.*900/)).toBeInTheDocument()
  })

  it('names who activated it from actorNames, and says the history comes from status changes', () => {
    h.agreement = { ...ACTIVE }
    render(<AgreementDetailPage />)
    expect(screen.getAllByText(/agreement\.page\.history\.by:.*Asha Admin/).length).toBeGreaterThan(0)
    expect(screen.getByText('agreement.page.history.fromStatusHistory')).toBeInTheDocument()
  })

  it('cancelled while in force: keeps the figures, says what still holds, offers no cancel', () => {
    h.agreement = {
      ...ACTIVE,
      status: 'cancelled',
      statusHistory: [
        ...ACTIVE.statusHistory,
        { from: 'active', to: 'cancelled', changedAt: '2026-11-05T09:00:00Z', changedBy: 'u-admin' },
      ],
    }
    render(<AgreementDetailPage />)
    expect(screen.getByText(/agreement\.page\.banner\.cancelledTitle/)).toBeInTheDocument()
    expect(screen.getByText(/agreement\.page\.banner\.afterDays:\{"count":61\}/)).toBeInTheDocument()
    expect(screen.getByText(/agreement\.page\.banner\.keptInvoices:\{"count":2\}/)).toBeInTheDocument()
    expect(screen.getByLabelText('agreementPage.band.label')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /agreementPage\.kids\.take/ })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'agreementPage.actions.more' }))
    expect(screen.queryByText('agreementPage.actions.end')).not.toBeInTheDocument()
  })

  it('cancelled as a draft: says it never billed, and that nothing billed', () => {
    h.agreement = {
      ...ACTIVE,
      status: 'cancelled',
      statusHistory: [{ from: 'draft', to: 'cancelled', changedAt: '2026-11-15T17:48:08Z', changedBy: 'u-admin', reason: 'wave smoke cleanup' }],
      students: STUDENTS.map((st) => ({ ...st, progress: { ...st.progress, billed: 0, paid: 0, outstanding: 0, notYetBilled: st.progress.allocation, invoiceCount: 0 } })),
      relatedInvoices: [],
    }
    render(<AgreementDetailPage />)
    expect(screen.getByRole('status')).toHaveTextContent('agreement.page.banner.cancelledDraftBody')
    expect(screen.getAllByText('“wave smoke cleanup”').length).toBeGreaterThan(0)
    expect(screen.getByText('agreementPage.band.moneyDraft')).toBeInTheDocument()
  })

  it('End agreement lists what it left open, links to settle it, and waits for it', () => {
    h.agreement = { ...ACTIVE }
    render(<AgreementDetailPage />)
    fireEvent.click(screen.getByRole('button', { name: 'agreementPage.actions.more' }))
    fireEvent.click(screen.getByText('agreementPage.actions.end'))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/agreementEnd\.items\.owed:.*3,000.*Aashik Chaudhary/)).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /agreementEnd\.items\.take/ })).toHaveAttribute('href', '/payments/record?invoiceId=inv-b&amount=3000&studentId=stu-b')
    expect(within(dialog).getByRole('link', { name: 'agreementEnd.items.openInvoice' })).toHaveAttribute('href', '/invoices/inv-b')
    expect(within(dialog).getByRole('radio', { name: /agreementEnd\.when\.mistake/ })).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(within(dialog).getByRole('button', { name: 'agreementEnd.reason.left' }))
    expect(within(dialog).getByRole('button', { name: /agreementEnd\.confirm\.date/ })).toBeDisabled()
    expect(within(dialog).getByRole('status')).toHaveTextContent(/agreementEnd\.block\.settle/)
  })

  it('the draft cancel button stays disabled until the reason has 5 characters', () => {
    h.agreement = { ...ACTIVE, status: 'draft', statusHistory: [], relatedInvoices: [] }
    render(<AgreementDetailPage />)
    fireEvent.click(screen.getByRole('button', { name: 'agreement.page.menu.cancelDraft' }))
    const dialog = screen.getByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: /agreement\.page\.menu\.cancelDraft/ })
    const reason = within(dialog).getByRole('textbox')
    expect(confirm).toBeDisabled()
    fireEvent.change(reason, { target: { value: 'abc' } })
    expect(confirm).toBeDisabled()
    fireEvent.change(reason, { target: { value: 'Made twice' } })
    expect(confirm).toBeEnabled()
  })

  it('a draft shows its banner, Cancel draft and Activate, and says nothing bills yet', () => {
    h.agreement = { ...ACTIVE, status: 'draft', statusHistory: [], relatedInvoices: [] }
    render(<AgreementDetailPage />)
    expect(screen.getByRole('status')).toHaveTextContent('agreement.page.banner.draft')
    expect(screen.getByRole('button', { name: 'agreement.page.menu.cancelDraft' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'agreementPage.actions.activate' })).toBeInTheDocument()
    expect(screen.getByText('agreementPage.band.moneyDraft')).toBeInTheDocument()
  })
})
