/**
 * Change price: the next bills send today's PATCH (version 2) with the start
 * day and the reason; a later month is a backend stub that sends nothing.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { PriceChangePage } from '../PriceChangePage'

const h = vi.hoisted(() => ({ navigate: vi.fn(), update: vi.fn(), pending: vi.fn(), billsIn: true }))
const fee = { id: 'mid', schoolId: 's', name: 'Tuition · Middle', academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 3200, currency: 'NPR', taxRate: 0, taxType: 'none', frequency: 'monthly', gradeLevels: ['6'], isActive: true, effectiveFrom: '2026-04-14', version: 1, createdAt: '', updatedAt: '' }

vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  useFeeStructures: () => ({ data: [fee] }),
  useFeeStructureVersions: () => ({ data: [fee] }),
  useYearInvoices: () => (h.billsIn ? { isSuccess: true, data: [{ id: '1', studentId: 'a', status: 'issued', issuedDate: '2026-11-17', grandTotal: 3200, lineItems: [{ feeStructureId: 'mid', total: 3200 }] }] } : { isSuccess: false, data: undefined }),
  useSchoolAgreements: () => ({ data: { items: [] } }),
  useUpdateFeeStructure: () => ({ mutateAsync: h.update, isPending: false }),
}))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: h.pending }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'bikram_sambat', locale: 'en-US', timezone: 'Asia/Kathmandu' }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a> }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  h.navigate.mockReset()
  h.update.mockReset().mockResolvedValue({ id: 'mid-v2' })
  h.pending.mockReset()
  h.billsIn = true
})
afterEach(cleanup)

const fill = () => {
  fireEvent.change(screen.getByLabelText(/priceChange\.new\b/), { target: { value: '3400' } })
  fireEvent.change(screen.getByLabelText(/priceChange\.why/), { target: { value: 'Committee, Asoj 22' } })
}

describe('PriceChangePage', () => {
  it('sends version 2 from the next bills with the start day and the reason', async () => {
    render(<PriceChangePage fee={fee as never} />)
    fill()
    fireEvent.click(screen.getByRole('button', { name: /priceChange\.submit/ }))
    await vi.waitFor(() => expect(h.update).toHaveBeenCalledWith({ id: 'mid', data: { amount: 3400, effectiveFrom: '2026-12-16', reason: 'Committee, Asoj 22' } }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/configuration/fee-structures', search: { sel: 'mid-v2' } })
  })

  it('a later month is a stub: nothing is sent', () => {
    render(<PriceChangePage fee={fee as never} />)
    fill()
    fireEvent.click(screen.getAllByRole('radio')[1])
    fireEvent.click(screen.getByRole('button', { name: /priceChange\.submit/ }))
    expect(h.pending).toHaveBeenCalled()
    expect(h.update).not.toHaveBeenCalled()
  })

  it('keeps the change off until this year\'s bills are counted', () => {
    h.billsIn = false
    render(<PriceChangePage fee={fee as never} />)
    fill()
    expect(screen.getByRole('button', { name: /priceChange\.submit/ })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('priceChange.counting')
  })
})
