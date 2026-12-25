/** The frame reads a parent's bills for the figure on Fees, and nothing for anyone else. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

const state = vi.hoisted(() => ({ role: 'Parent', school: 's' as string | null }))
const reads = vi.hoisted(() => ({ children: vi.fn(), bills: vi.fn() }))

vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: state.school }) }))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: { globalRole: 'StandardUser', assignments: { s: state.role } } }),
}))
vi.mock('../../../config/nav-v2', () => ({
  v2FrameOn: () => true,
  v2Role: (user: { assignments: Record<string, string> }) => user.assignments.s.toLowerCase(),
}))
vi.mock('../../../pages/v2/today/useParentToday', () => ({
  useMyChildren: (schoolId: string) => {
    reads.children(schoolId)
    return { children: [{ studentId: 'a' }, { studentId: 'b' }] }
  },
}))
vi.mock('../../../hooks/useAllStudentInvoices', () => ({ useAllStudentInvoices: (school: string, student: string) => reads.bills(school, student) }))

import { ParentBillsRead } from '../ParentBillsRead'

describe('ParentBillsRead', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.assign(state, { role: 'Parent', school: 's' })
  })

  it('reads the bills of each of a parent’s children at the school', () => {
    render(<ParentBillsRead />)
    expect(reads.bills.mock.calls).toEqual([['s', 'a'], ['s', 'b']])
  })

  it('reads nothing for a teacher, or with no school', () => {
    state.role = 'Teacher'
    render(<ParentBillsRead />)
    Object.assign(state, { role: 'Parent', school: null })
    render(<ParentBillsRead />)
    expect(reads.children).not.toHaveBeenCalled()
  })
})
