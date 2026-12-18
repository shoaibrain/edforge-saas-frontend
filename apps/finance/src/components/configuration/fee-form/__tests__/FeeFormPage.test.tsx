/**
 * New fee: nothing is sent until the fields the server checks are right;
 * the same fee twice turns the main action into "Change its price
 * instead"; Edit keeps the price and sends only what changed.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { FeeFormPage } from '../FeeFormPage'

const h = vi.hoisted(() => ({ navigate: vi.fn(), create: vi.fn(), update: vi.fn(), fees: [] as unknown[] }))
const existing = { id: 'pri', schoolId: 's', name: 'Tuition · Primary', academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 2800, currency: 'NPR', taxRate: 0, taxType: 'none', frequency: 'monthly', gradeLevels: ['1', '2'], isActive: true, effectiveFrom: '2026-10-18', createdAt: '', updatedAt: '' }

vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  useFeeStructures: () => ({ data: h.fees }),
  useGradeCounts: () => ({ data: [{ gradeLevel: '1', count: 24 }, { gradeLevel: '2', count: 22 }] }),
  useFeeAssignments: () => ({ data: undefined }),
  useCreateFeeStructure: () => ({ mutateAsync: h.create, isPending: false }),
  useUpdateFeeStructure: () => ({ mutateAsync: h.update, isPending: false }),
}))
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ gradeCodes: ['1', '2'], options: [], isLoading: false, source: 'enabledGradeLevels' }) }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'bikram_sambat', locale: 'en-US', timezone: 'Asia/Kathmandu' }), useSchoolCurrency: () => 'NPR' }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  h.navigate.mockReset()
  h.create.mockReset().mockResolvedValue({ id: 'new' })
  h.update.mockReset().mockResolvedValue({ id: 'pri' })
  h.fees = [existing]
})
afterEach(cleanup)

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('FeeFormPage', () => {
  it('sends nothing until the name, amount and grades are filled', () => {
    render(<FeeFormPage />)
    fireEvent.click(screen.getByRole('button', { name: 'feeForm.add' }))
    expect(screen.getByText('feeForm.fix')).toBeInTheDocument()
    expect(h.create).not.toHaveBeenCalled()
  })

  it('adds a new fee with what was picked', async () => {
    render(<FeeFormPage />)
    type(/feeForm\.name/, 'Computer Lab Fee')
    type(/feeForm\.amount/, '250')
    fireEvent.click(screen.getByRole('button', { name: /"grade":"1"/ }))
    fireEvent.click(screen.getByRole('button', { name: 'feeForm.add' }))
    await vi.waitFor(() => expect(h.create).toHaveBeenCalled())
    expect(h.create.mock.calls[0][0]).toMatchObject({ name: 'Computer Lab Fee', amount: 250, frequency: 'monthly', gradeLevels: ['1'], academicYearId: 'y', academicYear: '2083', currency: 'NPR' })
    expect(h.navigate).toHaveBeenCalledWith({ to: '/configuration/fee-structures', search: { sel: 'new' } })
  })

  it('turns the same fee twice into Change its price instead', () => {
    render(<FeeFormPage />)
    type(/feeForm\.name/, 'Tuition · Primary')
    type(/feeForm\.amount/, '2800')
    fireEvent.click(screen.getByRole('button', { name: /"grade":"1"/ }))
    fireEvent.click(screen.getByRole('button', { name: /"grade":"2"/ }))
    expect(screen.getByText(/feeForm\.dupTitle/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'feeForm.changeInstead' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'feeForm.add' })).not.toBeInTheDocument()
  })

  it('edits without touching the price and sends only what changed', async () => {
    render(<FeeFormPage fee={existing as never} />)
    expect(screen.getByLabelText(/feeForm\.amount/)).toHaveAttribute('readonly')
    type(/feeForm\.name/, 'Tuition · Lower primary')
    fireEvent.click(screen.getByRole('button', { name: 'feeForm.save' }))
    await vi.waitFor(() => expect(h.update).toHaveBeenCalledWith({ id: 'pri', data: { name: 'Tuition · Lower primary' } }))
  })

  it('makes an opt-in fee that bills only assigned students', async () => {
    render(<FeeFormPage />)
    type(/feeForm\.name/, 'Bus · Route A')
    type(/feeForm\.amount/, '1500')
    fireEvent.click(screen.getByRole('button', { name: 'feeForm.appliesOptIn' }))
    expect(screen.getByText('feeForm.appliesOptInHelp')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'feeForm.add' }))
    await vi.waitFor(() => expect(h.create).toHaveBeenCalled())
    expect(h.create.mock.calls[0][0]).toMatchObject({ name: 'Bus · Route A', assignmentMode: 'opt_in', gradeLevels: [] })
  })
})
