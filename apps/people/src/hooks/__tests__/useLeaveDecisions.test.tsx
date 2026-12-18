/**
 * S3-18 (W2-E3 part 1): the leave writes the phone and the desktop board share.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { LeaveRow } from '../../lib/people'

const h = vi.hoisted(() => ({ create: vi.fn(), approve: vi.fn(), reject: vi.fn(), cancel: vi.fn(), success: vi.fn(), error: vi.fn() }))
vi.mock('../useStaff', () => ({
  useCreateLeaveRequest: () => ({ mutateAsync: h.create }),
  useApproveLeave: () => ({ mutateAsync: h.approve }),
  useRejectLeave: () => ({ mutateAsync: h.reject }),
  useCancelLeave: () => ({ mutateAsync: h.cancel }),
}))
vi.mock('sonner', () => ({ toast: { success: h.success, error: h.error } }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))

import { useLeaveDecisions, useRecordLeave, type LeaveAsk } from '../useLeaveDecisions'

const row = { leave: { leaveId: 'lv-1', staffId: 'anita', staffName: 'Anita' } } as unknown as LeaveRow
const ask: LeaveAsk = { staffId: 'anita', leaveType: 'sick', startDate: '2026-12-02', endDate: '2026-12-02', durationType: 'full_day', reason: '  fever  ' }

beforeEach(() => {
  vi.clearAllMocks()
  h.create.mockResolvedValue({ leaveId: 'new-1', staffName: 'Anita' })
  h.approve.mockResolvedValue({})
})

describe('useLeaveDecisions', () => {
  it('approves with a note when there is one, and says whether the write went through', async () => {
    const { result } = renderHook(() => useLeaveDecisions())
    let ok: boolean | undefined
    await act(async () => { ok = await result.current.approve(row, 'Get well') })
    expect(ok).toBe(true)
    expect(h.approve).toHaveBeenCalledWith({ staffId: 'anita', leaveId: 'lv-1', data: { approvalNotes: 'Get well' } })
    h.reject.mockRejectedValue(new Error('no'))
    await act(async () => { ok = await result.current.turnDown(row, 'Exams week') })
    expect(ok).toBe(false)
    expect(h.error).toHaveBeenCalled()
  })

  it('approves several one after another, naming any that did not go through', async () => {
    h.approve.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('no'))
    const { result } = renderHook(() => useLeaveDecisions())
    const other = { ...row, leave: { ...row.leave, leaveId: 'lv-2', staffId: 'bikash', staffName: 'Bikash' } }
    await act(async () => { await result.current.approveAll([row, other]) })
    expect(h.approve).toHaveBeenCalledTimes(2)
    expect(h.success).toHaveBeenCalledWith('leaveBoard.done.approvedMany')
    expect(h.error).toHaveBeenCalledWith('leaveBoard.done.approveFailed')
  })

  it('approves with no data when there is no note', async () => {
    const { result } = renderHook(() => useLeaveDecisions())
    await act(async () => { result.current.approve(row) })
    await vi.waitFor(() => expect(h.approve).toHaveBeenCalledWith({ staffId: 'anita', leaveId: 'lv-1', data: {} }))
  })
})

describe('useRecordLeave', () => {
  it('records: creates the request with a trimmed reason, then approves it', async () => {
    const { result } = renderHook(() => useRecordLeave())
    let made: unknown
    await act(async () => { made = await result.current.submit(ask, true) })
    expect(made).toEqual({ leaveId: 'new-1', staffName: 'Anita' })
    expect(h.create).toHaveBeenCalledWith({ staffId: 'anita', data: { leaveType: 'sick', startDate: '2026-12-02', endDate: '2026-12-02', durationType: 'full_day', reason: 'fever' } })
    expect(h.approve).toHaveBeenCalledWith({ staffId: 'anita', leaveId: 'new-1', data: { approvalNotes: 'leaveBoard.record.note' } })
    expect(h.success).toHaveBeenCalledWith('leaveBoard.done.recorded')
  })

  it('a request is created only, never approved', async () => {
    const { result } = renderHook(() => useRecordLeave())
    await act(async () => { await result.current.submit(ask, false) })
    expect(h.approve).not.toHaveBeenCalled()
    expect(h.success).toHaveBeenCalledWith('leaveBoard.phone.requested')
  })

  it('a retry after a failed approval approves the request made, not a second one', async () => {
    h.approve.mockRejectedValueOnce(new Error('timeout'))
    const { result } = renderHook(() => useRecordLeave())
    let first: unknown = 'x'
    await act(async () => { first = await result.current.submit(ask, true) })
    expect(first).toBeNull()
    await act(async () => { await result.current.submit(ask, true) })
    expect(h.create).toHaveBeenCalledTimes(1)
    expect(h.approve).toHaveBeenCalledTimes(2)
  })

  it('a different ask, or forget, starts afresh', async () => {
    h.approve.mockRejectedValueOnce(new Error('timeout')).mockRejectedValueOnce(new Error('timeout'))
    const { result } = renderHook(() => useRecordLeave())
    await act(async () => { await result.current.submit(ask, true) })
    await act(async () => { await result.current.submit({ ...ask, endDate: '2026-12-03' }, true) })
    expect(h.create).toHaveBeenCalledTimes(2)
    act(() => result.current.forget())
    await act(async () => { await result.current.submit({ ...ask, endDate: '2026-12-03' }, true) })
    expect(h.create).toHaveBeenCalledTimes(3)
  })
})
