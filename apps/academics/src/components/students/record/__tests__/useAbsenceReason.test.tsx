import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useAbsenceReason } from '../useAbsenceReason'

const save = vi.hoisted(() => vi.fn())
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext({ user: { id: 'user-1' } }) }
})
vi.mock('../../../../services/staff.service', () => ({ getOwnStaffId: async () => 'me' }))
vi.mock('../../../../services/academics.service', () => ({
  getSection: async (sectionId: string) => ({ sectionId, primaryTeacherId: sectionId === 'other' ? 'someone' : 'me', coTeacherIds: [], isActive: true, status: sectionId === 'closed' ? 'closed' : 'active' }),
}))
vi.mock('../../../../hooks/useSectionAttendance', () => ({ useRecordSectionAttendance: () => ({ mutate: save, isPending: false }) }))

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>

describe('who adds the reason', () => {
  it('saves on the class the reader teaches, of those that marked the absence', async () => {
    const { result } = renderHook(() => useAbsenceReason({ studentId: 's1', schoolId: 'sc1', classroomIds: ['other', 'mine'], enabled: true }), { wrapper })
    await waitFor(() => expect(result.current.homeroom).toBe(true))
    result.current.save({ date: '2027-01-20', status: 'absent' }, 'medical', () => {})
    expect(save.mock.calls[0]![0]).toMatchObject({ sectionId: 'mine', excuseReason: 'medical' })
  })

  it('offers nothing on a closed class, and saves on an open one when there is one', async () => {
    const closed = renderHook(() => useAbsenceReason({ studentId: 's1', schoolId: 'sc1', classroomIds: ['closed'], enabled: true }), { wrapper })
    await new Promise((r) => setTimeout(r, 20))
    expect(closed.result.current.homeroom).toBe(false)
    const { result } = renderHook(() => useAbsenceReason({ studentId: 's1', schoolId: 'sc1', classroomIds: ['closed', 'mine'], enabled: true }), { wrapper })
    await waitFor(() => expect(result.current.homeroom).toBe(true))
    save.mockClear()
    result.current.save({ date: '2027-01-20', status: 'absent' }, 'medical', () => {})
    expect(save.mock.calls[0]![0]).toMatchObject({ sectionId: 'mine' })
  })

  it('offers nothing to a teacher of none of them', async () => {
    const { result } = renderHook(() => useAbsenceReason({ studentId: 's1', schoolId: 'sc1', classroomIds: ['other'], enabled: true }), { wrapper })
    await new Promise((r) => setTimeout(r, 20))
    expect(result.current.homeroom).toBe(false)
  })
})
