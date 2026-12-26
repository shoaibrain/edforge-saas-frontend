/**
 * #701: a student's opt-in fees on the account page, with End, Change and Add.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { toast } from 'sonner'

const h = vi.hoisted(() => ({
  bulk: vi.fn(),
  end: vi.fn(),
  items: [] as unknown[],
  fees: [] as unknown[],
  canEdit: true,
}))

const fee = (id: string, name: string, amount: number) => ({ id, name, amount, taxRate: 0, taxType: 'none', frequency: 'monthly', feeType: 'transport', isActive: true, assignmentMode: 'opt_in' })

vi.mock('@edforge/finance-services', () => ({
  useStudentFeeAssignments: () => ({ data: h.items, isLoading: false, isError: false }),
  useFeeStructures: () => ({ data: h.fees }),
  useBulkFeeAssignments: () => ({ mutateAsync: h.bulk, isPending: false }),
  useEndFeeAssignment: () => ({ mutateAsync: h.end, isPending: false }),
}))
vi.mock('@edforge/abac', () => ({ usePermission: () => h.canEdit }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-29' }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

import { AccountOptionalFees } from '../AccountOptionalFees'

const settings = { calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD' } as never
const format = (n: number) => `NPR ${n}`

beforeEach(() => {
  vi.mocked(toast.success).mockClear()
  vi.mocked(toast.error).mockClear()
  h.bulk.mockReset().mockResolvedValue({ action: 'assign', changed: ['stu-1'], unchanged: [], failed: [] })
  h.end.mockReset().mockResolvedValue({})
  h.items = [{ feeStructureId: 'bus-a', studentId: 'stu-1', effectiveFrom: '2026-10-01', status: 'active' }]
  h.fees = [fee('bus-a', 'Bus · Route A', 1500), fee('bus-b', 'Bus · Route B', 1800)]
  h.canEdit = true
})
afterEach(cleanup)

// A click that starts a mutation or opens the list: let what follows settle inside act.
const press = (el: HTMLElement) => act(async () => { fireEvent.click(el) })

const render1 = () => render(<AccountOptionalFees schoolId="s-1" studentId="stu-1" settings={settings} format={format} />)

describe('AccountOptionalFees', () => {
  it('lists the fee the student is assigned, with its price', () => {
    render1()
    expect(screen.getByText(/Bus · Route A · NPR 1500/)).toBeInTheDocument()
  })

  it('ends an assignment after a confirm', async () => {
    render1()
    fireEvent.click(screen.getByRole('button', { name: 'studentAccount.aside.optionalFees.end' }))
    await press(screen.getByRole('button', { name: 'studentAccount.aside.optionalFees.endYes' }))
    await vi.waitFor(() => expect(h.end).toHaveBeenCalledWith({ feeStructureId: 'bus-a', studentId: 'stu-1' }))
    expect(h.bulk).not.toHaveBeenCalled()
  })

  it('changes to another route: ends the current one, then assigns the new one from today', async () => {
    render1()
    fireEvent.click(screen.getByRole('button', { name: 'studentAccount.aside.optionalFees.change' }))
    await press(screen.getByRole('button', { name: /studentAccount\.aside\.optionalFees\.changeTo/ }))
    await press(await screen.findByRole('option', { name: /Bus · Route B/ }))
    await press(screen.getByRole('button', { name: 'studentAccount.aside.optionalFees.changeYes' }))
    await vi.waitFor(() => expect(h.bulk).toHaveBeenCalled())
    expect(h.end).toHaveBeenCalledWith({ feeStructureId: 'bus-a', studentId: 'stu-1' })
    expect(h.bulk).toHaveBeenCalledWith({ feeStructureId: 'bus-b', dto: { studentIds: ['stu-1'], action: 'assign', effectiveFrom: '2026-11-29' } })
    expect(h.end.mock.invocationCallOrder[0]).toBeLessThan(h.bulk.mock.invocationCallOrder[0])
  })

  const changeToRouteB = async () => {
    render1()
    fireEvent.click(screen.getByRole('button', { name: 'studentAccount.aside.optionalFees.change' }))
    await press(screen.getByRole('button', { name: /studentAccount\.aside\.optionalFees\.changeTo/ }))
    await press(await screen.findByRole('option', { name: /Bus · Route B/ }))
    await press(screen.getByRole('button', { name: 'studentAccount.aside.optionalFees.changeYes' }))
  }

  it('does not say added when the server refuses the student, and keeps the new fee to add', async () => {
    h.bulk.mockResolvedValue({ action: 'assign', changed: [], unchanged: [], failed: [{ studentId: 'stu-1' }] })
    await changeToRouteB()
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith('studentAccount.aside.optionalFees.stoppedNotAdded')

    await press(screen.getByRole('button', { name: 'studentAccount.aside.optionalFees.addYes' }))
    expect(h.end).toHaveBeenCalledTimes(1)
    expect(h.bulk).toHaveBeenCalledTimes(2)
    expect(toast.error).toHaveBeenLastCalledWith('studentAccount.aside.optionalFees.notAdded')
  })

  it('offers no Add when the only other fee is a copy of the one assigned (S3-14)', () => {
    h.fees = [fee('bus-a', 'Bus · Route A', 1500), fee('bus-a-copy', 'Bus · Route A', 1500)]
    render1()
    expect(screen.getByText(/Bus · Route A · NPR 1500/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'studentAccount.aside.optionalFees.add' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'studentAccount.aside.optionalFees.change' })).toBeNull()
  })

  it('offers no write controls without billing edit', () => {
    h.canEdit = false
    render1()
    expect(screen.queryByRole('button', { name: 'studentAccount.aside.optionalFees.end' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'studentAccount.aside.optionalFees.add' })).not.toBeInTheDocument()
  })
})
