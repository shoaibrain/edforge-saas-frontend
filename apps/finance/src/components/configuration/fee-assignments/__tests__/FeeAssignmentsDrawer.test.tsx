/**
 * #701: assign students to an opt-in fee, or end them, from the school's
 * active roster narrowed by grade and name.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'

const h = vi.hoisted(() => ({
  bulk: vi.fn(),
  refused: false,
  refetch: vi.fn(),
  assignments: [] as Array<{ studentId: string; effectiveFrom: string }>,
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}))

vi.mock('@edforge/finance-services', () => ({
  useEnrolledStudents: () => ({
    data: [
      { studentId: 'a', fullName: 'Asha Rai', currentGradeLevel: '1' },
      { studentId: 'b', fullName: 'Bikash Lama', currentGradeLevel: '1' },
      { studentId: 'c', fullName: 'Chandra Thapa', currentGradeLevel: '2' },
    ],
    isLoading: false,
  }),
  useFeeAssignments: () => (h.refused ? { data: undefined, isLoading: false, isError: true, refetch: h.refetch } : { data: h.assignments, isLoading: false }),
  useBulkFeeAssignments: () => ({ mutateAsync: h.bulk, isPending: false }),
}))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ calendarSystem: 'gregorian', currency: 'NPR' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-29' }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

import { FeeAssignmentsDrawer } from '../FeeAssignmentsDrawer'

const bus = { id: 'bus', name: 'Bus · Route A', gradeLevels: [], assignmentMode: 'opt_in' } as never

beforeEach(() => {
  h.bulk.mockReset().mockResolvedValue({ action: 'assign', changed: ['a', 'b'], unchanged: [], failed: [] })
  h.assignments = []
  h.refused = false
  Object.values(h.toast).forEach((f) => f.mockReset())
})
afterEach(cleanup)

const list = () => screen.getByRole('list', { name: 'feeAssignments.students' })

describe('FeeAssignmentsDrawer', () => {
  it('says a failed read and offers it again, counting nobody', () => {
    h.refused = true
    render(<FeeAssignmentsDrawer fee={bus} schoolId="s-1" onClose={vi.fn()} />)
    expect(screen.getByRole('alert').textContent).toContain('feeAssignments.readFailed')
    expect(screen.queryByText(/feeAssignments\.subtitle/)).toBeNull()
    expect(screen.queryByText('feeAssignments.none')).toBeNull()
    expect(screen.queryByRole('list', { name: 'feeAssignments.students' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'feeAssignments.retry' }))
    expect(h.refetch).toHaveBeenCalled()
  })

  it('narrows the roster by grade and by name', async () => {
    render(<FeeAssignmentsDrawer fee={bus} schoolId="s-1" onClose={vi.fn()} />)
    expect(within(list()).getAllByRole('checkbox')).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: /"grade":"2"|^2$|Grade 2/ }))
    expect(within(list()).getByText('Chandra Thapa')).toBeInTheDocument()
    expect(within(list()).queryByText('Asha Rai')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'feeAssignments.allGrades' }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bik' } })
    expect(within(list()).getByText('Bikash Lama')).toBeInTheDocument()
    expect(within(list()).queryByText('Chandra Thapa')).not.toBeInTheDocument()
    await act(async () => {})
  })

  it('assigns the students picked from the start date and says how many', async () => {
    render(<FeeAssignmentsDrawer fee={bus} schoolId="s-1" onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /"grade":"1"|^1$|Grade 1/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'feeAssignments.selectAll' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /feeAssignments\.assign/ })) })
    await vi.waitFor(() => expect(h.bulk).toHaveBeenCalled())
    expect(h.bulk).toHaveBeenCalledWith({ feeStructureId: 'bus', dto: { studentIds: ['a', 'b'], action: 'assign', effectiveFrom: '2026-11-29' } })
    expect(h.toast.success).toHaveBeenCalledWith(expect.stringContaining('feeAssignments.result.assigned:{"count":2}'))
  })

  it('ends assigned students, and warns about the ones the school does not have', async () => {
    h.assignments = [{ studentId: 'a', effectiveFrom: '2026-10-01' }, { studentId: 'gone', effectiveFrom: '2026-10-01' }]
    h.bulk.mockResolvedValue({ action: 'end', changed: ['a'], unchanged: [], failed: [{ studentId: 'gone', code: 'FEE_ASSIGNMENT_NOT_FOUND' }] })
    render(<FeeAssignmentsDrawer fee={bus} schoolId="s-1" onClose={vi.fn()} />)
    expect(screen.getByText('feeAssignments.unknownStudent')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: /Asha Rai/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /feeAssignments\.unknownStudent/ }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /feeAssignments\.end/ })) })
    await vi.waitFor(() => expect(h.bulk).toHaveBeenCalled())
    expect(h.bulk).toHaveBeenCalledWith({ feeStructureId: 'bus', dto: { studentIds: ['a', 'gone'], action: 'end' } })
    expect(h.toast.warning).toHaveBeenCalledWith(expect.stringContaining('feeAssignments.result.failed:{"count":1}'))
  })

  it('keeps the students that failed ticked, and lets the others go', async () => {
    h.bulk.mockResolvedValue({ action: 'assign', changed: ['a'], unchanged: [], failed: [{ studentId: 'b', code: 'X' }] })
    render(<FeeAssignmentsDrawer fee={bus} schoolId="s-1" onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Asha Rai/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Bikash Lama/ }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /feeAssignments\.assign/ })) })
    expect(screen.getByRole('checkbox', { name: /Asha Rai/ })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Bikash Lama/ })).toBeChecked()
  })
})
