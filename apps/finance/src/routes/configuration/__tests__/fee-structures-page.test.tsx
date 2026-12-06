/**
 * Fee structures: the year's fees grouped by type with every count from the
 * rows; a grade filters; the quick look offers what the fee's standing
 * allows. Only fee structures are read (S4-07), so nothing says what a fee
 * billed, nothing claims a fee never billed, and Delete is not offered.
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
  fee('hst', { name: 'Hostel Fee', feeType: 'hostel', isActive: false }),
]

vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active' }] }),
  useFeeStructures: () => ({ data: FEES, isSuccess: true, isError: false }),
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
  it('lists the active fees grouped by type, with chips counted from the rows', () => {
    render(<Page />)
    expect(names()).toEqual(['pri', 'adm', 'spt'])
    expect(screen.getByRole('button', { name: /feesPage\.chips\.in_use/ })).toHaveTextContent('3')
    expect(screen.getByRole('button', { name: /feesPage\.chips\.all/ })).toHaveTextContent('4')
    expect(screen.queryByRole('button', { name: /never_billed/ })).not.toBeInTheDocument()
  })

  it('counts the fees in use and shows no billed money it cannot read', () => {
    render(<Page />)
    const band = screen.getByRole('region', { name: 'feesPage.band' })
    expect(within(band).getByText('feesPage.inUse.label')).toBeInTheDocument()
    expect(band.textContent).not.toMatch(/feesPage\.billed|NPR\s?0\b/)
    expect(screen.queryByText('feesPage.table.billed')).not.toBeInTheDocument()
    expect(screen.getAllByText(/feesPage\.table\.groupCount/).length).toBeGreaterThan(0)
  })

  it('a grade in the band writes the URL', () => {
    render(<Page />)
    fireEvent.click(screen.getAllByRole("button", { name: /feesPage\.cost\.bar/ })[0])
    expect(h.navigate.mock.calls[0][0].search({})).toMatchObject({ grade: '1' })
  })

  it('offers Retire on an active fee and asks why before retiring', async () => {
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

  it('never offers Delete: without a per-fee usage total a fee that billed could be the one deleted', () => {
    h.search = { sel: 'spt', chip: 'all' }
    render(<Page />)
    const panel = screen.getByRole('complementary', { name: 'feesPage.quick.label' })
    expect(within(panel).getByRole('button', { name: 'feesPage.quick.retire' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /delete/i })).not.toBeInTheDocument()
    expect(panel.textContent).not.toMatch(/thisYear|neverBilled|agreements/)
  })

  it('offers Bring back on a retired fee', () => {
    h.search = { sel: 'hst', chip: 'all' }
    render(<Page />)
    const panel = screen.getByRole('complementary', { name: 'feesPage.quick.label' })
    expect(within(panel).getByRole('button', { name: 'feesPage.quick.restore' })).toBeInTheDocument()
  })
})
