/**
 * S3-18 (W2-E3 part 1): the leave writes the phone and the desktop board share.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { LeaveRow } from '../../lib/people'

const h = vi.hoisted(() => ({ approve: vi.fn(), reject: vi.fn(), cancel: vi.fn(), success: vi.fn(), error: vi.fn() }))
vi.mock('../useStaff', () => ({
  useApproveLeave: () => ({ mutateAsync: h.approve }),
  useRejectLeave: () => ({ mutateAsync: h.reject }),
  useCancelLeave: () => ({ mutateAsync: h.cancel }),
}))
vi.mock('sonner', () => ({ toast: { success: h.success, error: h.error } }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))

import { useLeaveDecisions } from '../useLeaveDecisions'

const row = { leave: { leaveId: 'lv-1', staffId: 'anita', staffName: 'Anita' } } as unknown as LeaveRow

beforeEach(() => {
  vi.clearAllMocks()
  h.approve.mockResolvedValue({})
})

describe('useLeaveDecisions', () => {
  it('approves with a note when there is one, and runs after only on success', async () => {
    const after = vi.fn()
    const { result } = renderHook(() => useLeaveDecisions())
    await act(async () => { result.current.approve(row, after, 'Get well') })
    await vi.waitFor(() => expect(after).toHaveBeenCalled())
    expect(h.approve).toHaveBeenCalledWith({ staffId: 'anita', leaveId: 'lv-1', data: { approvalNotes: 'Get well' } })
    h.reject.mockRejectedValue(new Error('no'))
    const after2 = vi.fn()
    await act(async () => { result.current.turnDown(row, 'Exams week', after2) })
    await vi.waitFor(() => expect(h.error).toHaveBeenCalled())
    expect(after2).not.toHaveBeenCalled()
  })

  it('approves with no data when there is no note', async () => {
    const { result } = renderHook(() => useLeaveDecisions())
    await act(async () => { result.current.approve(row) })
    await vi.waitFor(() => expect(h.approve).toHaveBeenCalledWith({ staffId: 'anita', leaveId: 'lv-1', data: {} }))
  })
})

