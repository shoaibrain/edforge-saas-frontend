/**
 * AG-D6 / FIN-AG.9: only a TenantAdmin can activate; the header shows the
 * terms version; a draft among the activation conflicts is labelled; a 403
 * AGREEMENT_ACTIVATION_TENANT_ADMIN_ONLY says who can.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({
  admin: true,
  activate: vi.fn(),
  toastError: vi.fn(),
  agreement: {
    id: 'agr-1',
    title: 'Sharma family',
    status: 'draft',
    version: 2,
    termsVersion: 3,
    schoolId: 'school-1',
    payer: { name: 'Ram Sharma' },
    agreementType: 'fixed_total',
    studentIds: ['stu-1'],
    coveredFeeTypes: ['tuition'],
    terms: { agreementType: 'fixed_total', totalAmount: 1000, allocation: [{ studentId: 'stu-1', amount: 1000 }] },
    billingFrequency: 'monthly',
    currency: 'NPR',
    effectiveFrom: '2026-09-01',
    effectiveTo: '2027-06-30',
    statusHistory: [],
    createdBy: 'u-1',
    createdAt: '2026-08-01T00:00:00Z',
  },
}))

vi.mock('@edforge/finance-services', () => ({
  useContactReach: () => ({ known: true, mayReach: () => true }),
  useStudentFamily: () => ({ data: undefined }),
  useAgreement: () => ({ data: h.agreement, isLoading: false, isPending: false, error: null, refetch: vi.fn() }),
  useAgreementVersions: () => ({ data: [] }),
  useActivateAgreement: () => ({ mutateAsync: h.activate, isPending: false }),
  useCancelAgreement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useEndAgreement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useFeeStructures: () => ({ data: [] }),
  usePaymentsOfStudents: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }] }),
}))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['admin'], useFinanceFlag: () => false, useIsTenantAdmin: () => h.admin, usePermission: () => true }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: h.toastError } }))
vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({ agreementId: 'agr-1' }),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: { div: ({ children, initial: _i, animate: _a, exit: _e, ...rest }: Record<string, unknown>) => <div {...rest}>{children as React.ReactNode}</div> },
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
  h.admin = true
  h.activate.mockReset()
  h.toastError.mockReset()
})

const activateButton = () => screen.getByRole('button', { name: 'agreementPage.actions.activate' })

describe('Agreement detail — Wave 2', () => {
  it('shows the terms version', () => {
    render(<AgreementDetailPage />)
    expect(screen.getByText('agreementPage.version|3')).toBeInTheDocument()
  })

  it('a non-TenantAdmin sees Activate disabled, with why', () => {
    h.admin = false
    render(<AgreementDetailPage />)
    expect(activateButton()).toBeDisabled()
    expect(screen.getAllByText('agreement.tenantAdminOnly').length).toBeGreaterThan(0)
  })

  it('labels a standard draft among the open-invoice conflicts', async () => {
    h.activate.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          code: 'CONFLICTING_OPEN_INVOICES',
          conflicts: [{ invoiceId: 'i1', invoiceNumber: 'INV-1', grandTotal: 100, matchedFeeTypes: [], isDraft: true }],
        },
      },
    })
    render(<AgreementDetailPage />)
    fireEvent.click(activateButton())
    fireEvent.click(screen.getByRole('button', { name: 'agreement.activateDialog.confirm' }))
    expect(await screen.findByText('agreement.conflict.draft')).toBeInTheDocument()
  })

  it('a 403 AGREEMENT_ACTIVATION_TENANT_ADMIN_ONLY says who can activate', async () => {
    h.activate.mockRejectedValueOnce({ response: { status: 403, data: { code: 'AGREEMENT_ACTIVATION_TENANT_ADMIN_ONLY', message: 'raw' } } })
    render(<AgreementDetailPage />)
    fireEvent.click(activateButton())
    fireEvent.click(screen.getByRole('button', { name: 'agreement.activateDialog.confirm' }))
    await waitFor(() => expect(h.toastError).toHaveBeenCalledWith('financeErrors.agreementActivationTenantAdminOnly'))
  })
})
