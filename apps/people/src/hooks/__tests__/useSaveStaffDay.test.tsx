/**
 * S3-17 (W2-E2 part 2): the one staff attendance save the phone and the
 * desktop register share, a stale save (409) included.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { RegisterLine } from '../../lib/people'

const h = vi.hoisted(() => ({ mutateAsync: vi.fn(), success: vi.fn(), error: vi.fn() }))
vi.mock('../usePeopleData', () => ({ useMarkStaffAttendance: () => ({ mutateAsync: h.mutateAsync, isPending: false }) }))
vi.mock('sonner', () => ({ toast: { success: h.success, error: h.error } }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('@edforge/date-utils', () => ({ useSchoolDate: () => ({ format: (v: string) => v }) }))

import { isAttendanceConflict, useSaveStaffDay } from '../useSaveStaffDay'

const DATE = '2026-11-30'
const lines = [{ row: { id: 'anita' }, status: 'present', saved: false }] as unknown as RegisterLine[]
const day = { schoolId: 's', date: DATE, entries: [], markedBy: 'u', markedAt: 'x', version: 4 }
const conflict = { response: { status: 409, data: { code: 'STAFF_ATTENDANCE_VERSION_CONFLICT', message: 'Version conflict' } } }

beforeEach(() => vi.clearAllMocks())

describe('isAttendanceConflict', () => {
  it('is a 409 with the version conflict code only', () => {
    expect(isAttendanceConflict(conflict)).toBe(true)
    expect(isAttendanceConflict({ response: { status: 409, data: { code: 'SOMETHING_ELSE' } } })).toBe(false)
    expect(isAttendanceConflict({ response: { status: 500, data: { code: 'STAFF_ATTENDANCE_VERSION_CONFLICT' } } })).toBe(false)
    expect(isAttendanceConflict(new Error('offline'))).toBe(false)
  })
})

describe('useSaveStaffDay', () => {
  it('saves with the version the day was read at, and says so', async () => {
    h.mutateAsync.mockResolvedValue({})
    const reread = vi.fn()
    const { result } = renderHook(() => useSaveStaffDay('s', DATE, day, reread))
    let out = ''
    await act(async () => { out = await result.current.save(lines) })
    expect(out).toBe('saved')
    expect(h.mutateAsync).toHaveBeenCalledWith({ date: DATE, entries: [{ staffId: 'anita', status: 'present' }], expectedVersion: 4 })
    expect(h.success).toHaveBeenCalledWith('attendance.saved')
    expect(reread).not.toHaveBeenCalled()
  })

  it('sends version 0 for a day never saved, so one saved meanwhile is refused', async () => {
    h.mutateAsync.mockResolvedValue({})
    const { result } = renderHook(() => useSaveStaffDay('s', DATE, undefined, vi.fn()))
    await act(async () => { await result.current.save(lines) })
    expect(h.mutateAsync.mock.calls[0][0].expectedVersion).toBe(0)
  })

  it('on a 409 version conflict says someone else saved the day and reads it again', async () => {
    h.mutateAsync.mockRejectedValue(conflict)
    const reread = vi.fn()
    const { result } = renderHook(() => useSaveStaffDay('s', DATE, day, reread))
    let out = ''
    await act(async () => { out = await result.current.save(lines) })
    expect(out).toBe('conflict')
    expect(h.error).toHaveBeenCalledWith('attendance.conflict')
    expect(reread).toHaveBeenCalledTimes(1)
    expect(h.success).not.toHaveBeenCalled()
  })

  it('any other refusal shows the server message and reads nothing again', async () => {
    h.mutateAsync.mockRejectedValue({ response: { status: 409, data: { code: 'OTHER', message: 'Nope' } } })
    const reread = vi.fn()
    const { result } = renderHook(() => useSaveStaffDay('s', DATE, day, reread))
    let out = ''
    await act(async () => { out = await result.current.save(lines) })
    expect(out).toBe('failed')
    expect(h.error).toHaveBeenCalledTimes(1)
    expect(h.error).not.toHaveBeenCalledWith('attendance.conflict')
    expect(reread).not.toHaveBeenCalled()
  })
})
