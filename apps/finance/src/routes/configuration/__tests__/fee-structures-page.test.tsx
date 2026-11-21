/**
 * Fee structures: the year's fees grouped by type with every count from the
 * rows; a grade filters; the quick look offers what the fee's standing
 * allows (retire a billed fee, delete one that never billed).
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Page from '../fee-structures'

const h = vi.hoisted(() => ({ navigate: vi.fn(), search: {} as Record<string, unknown>, update: vi.fn(), remove: vi.fn() }))
const fee = (id: string, over: Record<string, unknown> = {}) => ({
  id, schoolId: 's', name: id, academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 1000, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: [], isActive: true, effectiveFrom: '2026-04-14', createdAt: '2026-04-01T00:00:00Z', updatedAt: '', ...over,
})
const FEES = [
  fee('pri', { name: 'Tuition · Primary', amount: 2800, gradeLevels: ['1'] }),
  fee('adm', { name: 'Admission Fee', feeType: 'admission', frequency: 'one_time', amount: 20000, autoApplyOnEnrollment: true }),
  fee('spt', { name: 'Sports Fee', feeType: 'miscellaneous', frequency: 'annual' }),
]
const INVOICES = [{ id: 'i1', studentId: 'a', status: 'issued', grandTotal: 22800, amountPaid: 0, lineItems: [{ feeStructureId: 'pri', total: 2800 }, { feeStructureId: 'adm', total: 20000 }] }]

vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active' }] }),
  useFeeStructures: () => ({ data: FEES, isSuccess: true, isError: false }),
  useYearInvoices: () => ({ data: INVOICES, isSuccess: true, isError: false }),
  useSchoolAgreements: () => ({ data: { items: [] } }),
  useFeeStructureVersions: () => ({ data: undefined }),
  useCreateFeeStructure: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateFeeStructure: () => ({ mutateAsync: h.update, isPending: false }),
  useDeleteFeeStructure: () => ({ mutateAsync: h.remove, isPending: false }),
}))
vi.mock('../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ gradeCodes: ['1', '2'], options: [], isLoading: false, source: 'enabledGradeLevels' }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22' }))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('../../../components/configuration/FeeStructureForm', () => ({ FeeStructureForm: () => <div>fee form</div> }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, useSearch: () => h.search }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  h.navigate.mockReset()
  h.update.mockReset().mockResolvedValue({})
  h.remove.mockReset().mockResolvedValue({})
  h.search = {}
})
afterEach(cleanup)

const names = () => screen.getAllByRole('row').filter((r) => r.getAttribute('data-row-id')).map((r) => r.getAttribute('data-row-id'))

describe('Fee structures', () => {
  it('lists the fees in use grouped by type, with chips counted from the rows', () => {
    render(<Page />)
    expect(names()).toEqual(['pri', 'adm'])
    expect(screen.getByRole('button', { name: /feesPage\.chips\.never_billed/ })).toHaveTextContent('1')
    expect(screen.getByRole('button', { name: /feesPage\.chips\.all/ })).toHaveTextContent('3')
  })

  it('a grade in the band writes the URL', () => {
    render(<Page />)
    fireEvent.click(screen.getAllByRole("button", { name: /feesPage\.cost\.bar/ })[0])
    expect(h.navigate.mock.calls[0][0].search({})).toMatchObject({ grade: '1' })
  })

  it('offers Retire on a fee that billed and asks why before retiring', async () => {
    h.search = { sel: 'pri' }
    render(<Page />)
    const panel = screen.getByRole('complementary', { name: 'feesPage.quick.label' })
    fireEvent.click(within(panel).getByRole('button', { name: 'feesPage.quick.retire' }))
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.dialog.retireConfirm' }))
    expect(screen.getByRole('alert')).toHaveTextContent('feesPage.dialog.reasonRequired')
    fireEvent.change(screen.getByLabelText(/feesPage\.dialog\.reason/), { target: { value: 'Replaced by the new rate card' } })
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.dialog.retireConfirm' }))
    await vi.waitFor(() => expect(h.update).toHaveBeenCalledWith({ id: 'pri', data: { isActive: false, reason: 'Replaced by the new rate card' } }))
  })

  it('offers Delete only on a fee that never billed', () => {
    h.search = { sel: 'spt', chip: 'all' }
    render(<Page />)
    const panel = screen.getByRole('complementary', { name: 'feesPage.quick.label' })
    expect(within(panel).getByRole('button', { name: 'feesPage.quick.delete' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'feesPage.quick.retire' })).not.toBeInTheDocument()
  })
})
