/**
 * Q6 (S11-05): the roll call writes only on Save. The retry timer runs only
 * while a save is queued and online; a draft kept on this device is never
 * sent; two flushes never send twice.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'

vi.mock('../../services/academics.service', () => ({ recordBulkSectionAttendance: vi.fn() }))

import { unsentRollCallKeys } from '@edforge/config/user-storage'
import { getWaitingSaveCounts, getWaitingSaves } from '@edforge/config/waiting-saves'
import { recordBulkSectionAttendance } from '../../services/academics.service'
import { rollDraftKey, sendStoredRollCalls, useOfflineAttendance } from '../useOfflineAttendance'

const KEY = 'attendance:sch-1:sec-1:2026-12-07'
const ENTRIES = [
  { studentId: 's1', status: 'absent' as const, notes: '', excuseReason: 'medical' },
  { studentId: 's2', status: 'present' as const, notes: '' },
]

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: online, configurable: true })
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

const mount = (onSave: ReturnType<typeof vi.fn>) =>
  renderHook(() => useOfflineAttendance({ schoolId: 'sch-1', sectionId: 'sec-1', date: '2026-12-07', onSave: onSave as never }))

describe('useOfflineAttendance: autosave only while a save is queued (Q6)', () => {
  beforeEach(() => {
    localStorage.clear()
    Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true })
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('a clean mount never writes, however long it stays open', async () => {
    const onSave = vi.fn().mockResolvedValue({ errors: [] })
    mount(onSave)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(onSave).not.toHaveBeenCalled()
  })

  it('a kept draft is never sent, comes back after a remount, and is not an unsent roll call', async () => {
    const onSave = vi.fn().mockResolvedValue({ errors: [] })
    const first = mount(onSave)
    act(() => first.result.current.keepDraft(ENTRIES))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000)
    })
    expect(onSave).not.toHaveBeenCalled()
    expect(unsentRollCallKeys()).toEqual([])
    first.unmount()

    const again = mount(onSave)
    expect(again.result.current.draft).toEqual(ENTRIES)
    expect(again.result.current.pending).toBeNull()
    act(() => again.result.current.dropDraft())
    expect(localStorage.getItem(rollDraftKey(KEY))).toBeNull()
    expect(again.result.current.draft).toBeNull()
  })

  it('a save made offline goes out exactly once when the internet is back', async () => {
    const onSave = vi.fn().mockResolvedValue({ errors: [] })
    const { result } = mount(onSave)
    act(() => setOnline(false))
    act(() => result.current.persistLocally(ENTRIES))
    await act(async () => {
      await result.current.save()
    })
    expect(result.current.saveStatus).toBe('offline')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(onSave).not.toHaveBeenCalled()

    await act(async () => {
      setOnline(true)
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(result.current.pending).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000)
    })
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('a failed save is retried by the timer, which stops once it succeeds', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValue({ errors: [] })
    const { result } = mount(onSave)
    act(() => result.current.persistLocally(ENTRIES))
    await act(async () => {
      await result.current.save()
    })
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(result.current.saveStatus).toBe('error')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })
    expect(onSave).toHaveBeenCalledTimes(2)
    expect(result.current.saveStatus).toBe('saved')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(onSave).toHaveBeenCalledTimes(2)
  })

  it('two flushes at once send once', async () => {
    let finish: (v: unknown) => void = () => {}
    const onSave = vi.fn(() => new Promise((resolve) => { finish = resolve }))
    const { result } = mount(onSave as never)
    act(() => result.current.persistLocally(ENTRIES))
    await act(async () => {
      void result.current.save()
      void result.current.save()
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(onSave).toHaveBeenCalledTimes(1)
    await act(async () => {
      finish({ errors: [] })
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(result.current.saveStatus).toBe('saved')
  })

  it('a save the server refuses (a 4xx) is parked: kept and counted, never retried alone, and the refusal is exposed (edforge#1669)', async () => {
    const refused = { response: { status: 400, data: { statusCode: 400, code: 'ATTENDANCE_DATE_IN_FUTURE', message: 'future' } } }
    const onSave = vi.fn().mockRejectedValue(refused)
    const { result } = mount(onSave)
    act(() => result.current.persistLocally(ENTRIES))
    await act(async () => {
      await result.current.save()
    })
    expect(result.current.saveStatus).toBe('error')
    expect(result.current.refusal).toBe(refused)
    expect(result.current.parked).toMatchObject({ status: 400, code: 'ATTENDANCE_DATE_IN_FUTURE' })
    expect(result.current.pending?.map((e) => e.studentId)).toEqual(['s1', 's2'])
    expect(unsentRollCallKeys()).toEqual([KEY])
    expect(getWaitingSaveCounts()).toMatchObject({ waiting: 0, parked: 1 })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
      setOnline(false)
      setOnline(true)
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('a parked save survives a reload, and Retry sends it as a new save with a new mutationId', async () => {
    const refused = { response: { status: 409, data: { statusCode: 409, code: 'IDEMPOTENCY_CONFLICT', message: 'conflict' } } }
    const onSave = vi.fn().mockRejectedValueOnce(refused).mockResolvedValue({ errors: [] })
    const first = mount(onSave)
    act(() => first.result.current.persistLocally(ENTRIES))
    await act(async () => {
      await first.result.current.save()
    })
    first.unmount()

    const again = mount(onSave)
    expect(again.result.current.parked).toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(onSave).toHaveBeenCalledTimes(1)
    await act(async () => {
      await again.result.current.retryParked()
    })
    expect(onSave).toHaveBeenCalledTimes(2)
    expect(onSave.mock.calls[1][1]).not.toBe(onSave.mock.calls[0][1])
    expect(onSave.mock.calls[1][0]).toEqual(onSave.mock.calls[0][0])
    expect(again.result.current.parked).toBeNull()
    expect(again.result.current.saveStatus).toBe('saved')
    expect(unsentRollCallKeys()).toEqual([])
  })

  it('Discard is the only way a parked save leaves this device', async () => {
    const onSave = vi.fn().mockRejectedValue({ response: { status: 403, data: { statusCode: 403 } } })
    const { result } = mount(onSave)
    act(() => result.current.persistLocally(ENTRIES))
    await act(async () => {
      await result.current.save()
    })
    expect(unsentRollCallKeys()).toEqual([KEY])
    act(() => result.current.discardParked())
    expect(result.current.parked).toBeNull()
    expect(result.current.pending).toBeNull()
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(getWaitingSaveCounts().total).toBe(0)
  })

  it('a queued save is in the shared waiting count until the server has it', async () => {
    const onSave = vi.fn().mockResolvedValue({ errors: [] })
    const { result } = mount(onSave)
    act(() => setOnline(false))
    act(() => result.current.persistLocally(ENTRIES))
    expect(getWaitingSaveCounts()).toMatchObject({ waiting: 1, parked: 0 })
    await act(async () => {
      setOnline(true)
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(getWaitingSaveCounts().total).toBe(0)
  })

  it('a dropped connection keeps the save queued for the retry', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue({ errors: [] })
    const { result } = mount(onSave)
    act(() => result.current.persistLocally(ENTRIES))
    await act(async () => {
      await result.current.save()
    })
    expect(result.current.refusal).toBeNull()
    expect(result.current.pending).not.toBeNull()
  })

  it('every retry of one save reuses its mutationId, and a new Save gets a new one (edforge#1659)', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValue({ errors: [] })
    const { result, unmount } = mount(onSave)
    act(() => result.current.persistLocally(ENTRIES))
    await act(async () => {
      await result.current.save()
    })
    const first = onSave.mock.calls[0][1]
    expect(first).toMatch(/^[0-9a-f-]{36}$/)
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}').mutationId).toBe(first)

    // A reload keeps the queued save's id for the retry.
    unmount()
    const again = mount(onSave)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })
    expect(onSave).toHaveBeenCalledTimes(2)
    expect(onSave.mock.calls[1][1]).toBe(first)

    act(() => again.result.current.persistLocally(ENTRIES))
    await act(async () => {
      await again.result.current.save()
    })
    expect(onSave.mock.calls[2][1]).not.toBe(first)
  })

  it('sends the loaded version with each row', async () => {
    const onSave = vi.fn().mockResolvedValue({ errors: [] })
    const { result } = mount(onSave)
    act(() => result.current.persistLocally([{ ...ENTRIES[0], expectedVersion: 3 }, { ...ENTRIES[1], expectedVersion: 0 }]))
    await act(async () => {
      await result.current.save()
    })
    expect(onSave.mock.calls[0][0].map((r: { expectedVersion?: number }) => r.expectedVersion)).toEqual([3, 0])
  })

  it('a mixed answer: saved rows are done, a conflict is not retried, and the failed row goes again inside the first request, unchanged, under the same id', async () => {
    const onSave = vi
      .fn()
      .mockResolvedValueOnce({
        errors: [],
        outcomes: [
          { studentId: 's1', result: 'conflict', code: 'ATTENDANCE_VERSION_CONFLICT', currentVersion: 4 },
          { studentId: 's2', result: 'failed', code: 'INTERNAL' },
          { studentId: 's3', result: 'updated' },
        ],
      })
      .mockResolvedValue({
        errors: [],
        outcomes: [
          { studentId: 's1', result: 'conflict', code: 'ATTENDANCE_VERSION_CONFLICT', currentVersion: 4, replayed: true },
          { studentId: 's2', result: 'created' },
          { studentId: 's3', result: 'updated', replayed: true },
        ],
      })
    const { result } = mount(onSave)
    act(() => result.current.persistLocally([...ENTRIES, { studentId: 's3', status: 'late' as const, notes: '' }]))
    await act(async () => {
      await result.current.save()
    })
    const first = onSave.mock.calls[0][1]
    expect(result.current.saveStatus).toBe('error')
    expect(result.current.outcome?.saved).toEqual(['s3'])
    expect(result.current.outcome?.conflict.map((o) => o.studentId)).toEqual(['s1'])
    expect(result.current.pending?.map((e) => e.studentId)).toEqual(['s2'])

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })
    expect(onSave).toHaveBeenCalledTimes(2)
    expect(JSON.stringify(onSave.mock.calls[1][0])).toBe(JSON.stringify(onSave.mock.calls[0][0]))
    expect(onSave.mock.calls[1][1]).toBe(first)
    expect(onSave.mock.calls[0][2]).toEqual(['s1', 's2', 's3'])
    expect(onSave.mock.calls[1][2]).toEqual(['s2'])
    // The replayed conflict was already the teacher's; the open row is now saved.
    expect(result.current.outcome?.conflict).toEqual([])
    expect(result.current.saveStatus).toBe('saved')
    expect(result.current.pending).toBeNull()
  })

  it('every retry of one save, also after a reload and at sign-out, sends the exact first request under the same id', async () => {
    const ROWS = [
      { studentId: 's1', status: 'absent' as const, notes: '', excuseReason: 'medical', expectedVersion: 2 },
      { studentId: 's2', status: 'present' as const, notes: 'came at 9', expectedVersion: 0 },
      { studentId: 's3', status: 'late' as const, notes: '', expectedVersion: 5 },
    ]
    const failS3 = { errors: [], outcomes: [
      { studentId: 's1', result: 'updated' }, { studentId: 's2', result: 'created' }, { studentId: 's3', result: 'failed', code: 'ATTENDANCE_CONTENDED' },
    ] }
    const onSave = vi.fn().mockResolvedValue(failS3)
    const first = mount(onSave)
    act(() => first.result.current.persistLocally(ROWS))
    await act(async () => {
      await first.result.current.save()
    })
    expect(first.result.current.pending?.map((e) => e.studentId)).toEqual(['s3'])
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })
    first.unmount()

    const again = mount(onSave)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })
    again.unmount()

    vi.mocked(recordBulkSectionAttendance).mockResolvedValue(failS3 as never)
    await sendStoredRollCalls()

    const sent = [
      { studentId: 's1', status: 'absent', excuseReason: 'medical', expectedVersion: 2 },
      { studentId: 's2', status: 'present', notes: 'came at 9', expectedVersion: 0 },
      { studentId: 's3', status: 'late', expectedVersion: 5 },
    ]
    expect(onSave).toHaveBeenCalledTimes(3)
    const id = onSave.mock.calls[0][1]
    for (const [records, mutationId] of onSave.mock.calls) {
      expect(records).toEqual(sent)
      expect(mutationId).toBe(id)
    }
    expect(vi.mocked(recordBulkSectionAttendance)).toHaveBeenCalledWith({
      schoolId: 'sch-1', sectionId: 'sec-1', date: '2026-12-07', records: sent, mutationId: id,
    })
  })

  it('keeps the classroom name with a queued save, for the sign-out question', () => {
    const onSave = vi.fn()
    const { result } = renderHook(() =>
      useOfflineAttendance({ schoolId: 'sch-1', sectionId: 'sec-1', date: '2026-12-07', label: 'Grade 6 A', onSave: onSave as never }),
    )
    act(() => setOnline(false))
    act(() => result.current.persistLocally(ENTRIES))
    expect(getWaitingSaves()).toEqual([expect.objectContaining({ kind: 'StudentSectionAttendanceEvent', label: 'Grade 6 A', status: 'waiting' })])
  })

  it('a refused or conflicting row alone leaves nothing queued', async () => {
    const onSave = vi.fn().mockResolvedValue({
      errors: [],
      outcomes: [
        { studentId: 's1', result: 'refused', code: 'ATTENDANCE_STUDENT_NOT_ON_ROSTER' },
        { studentId: 's2', result: 'unchanged', replayed: true },
      ],
    })
    const { result } = mount(onSave)
    act(() => result.current.persistLocally(ENTRIES))
    await act(async () => {
      await result.current.save()
    })
    expect(result.current.saveStatus).toBe('error')
    expect(result.current.pending).toBeNull()
    expect(unsentRollCallKeys()).toEqual([])
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(onSave).toHaveBeenCalledTimes(1)
  })
})

describe('useOfflineAttendance: a save left waiting goes out on reconnect', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.mocked(recordBulkSectionAttendance).mockReset()
    Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true })
  })

  const queueOfflineAndLeave = async () => {
    const page = mount(vi.fn())
    act(() => setOnline(false))
    act(() => page.result.current.persistLocally(ENTRIES))
    page.unmount()
  }

  it('sends once, with the id it was saved under, after the page was left', async () => {
    vi.mocked(recordBulkSectionAttendance).mockResolvedValue({ errors: [] } as never)
    await queueOfflineAndLeave()
    const { mutationId } = JSON.parse(localStorage.getItem(KEY) as string)
    await act(async () => setOnline(true))
    expect(recordBulkSectionAttendance).toHaveBeenCalledTimes(1)
    expect(recordBulkSectionAttendance).toHaveBeenCalledWith(expect.objectContaining({ sectionId: 'sec-1', mutationId }))
    expect(unsentRollCallKeys()).toEqual([])
  })

  it('leaves an open page to send its own, so nothing goes twice', async () => {
    const onSave = vi.fn().mockResolvedValue({ errors: [] })
    const page = mount(onSave)
    act(() => setOnline(false))
    act(() => page.result.current.persistLocally(ENTRIES))
    await act(async () => setOnline(true))
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(recordBulkSectionAttendance).not.toHaveBeenCalled()
    page.unmount()
  })

  it('keeps the marks when the send fails again', async () => {
    vi.mocked(recordBulkSectionAttendance).mockRejectedValue(new TypeError('Failed to fetch'))
    await queueOfflineAndLeave()
    await act(async () => setOnline(true))
    expect(unsentRollCallKeys()).toEqual([KEY])
  })
})

describe('useOfflineAttendance: a send with no answer is not called failed', () => {
  beforeEach(() => {
    localStorage.clear()
    Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true })
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('says no answer came back, and sends the same save again by itself', async () => {
    const lost = Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK', config: { method: 'post' } })
    const onSave = vi.fn().mockRejectedValueOnce(lost).mockResolvedValue({ errors: [] })
    const { result } = mount(onSave)
    act(() => result.current.persistLocally(ENTRIES))
    await act(async () => {
      await result.current.save()
    })
    expect(result.current.saveStatus).toBe('unanswered')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(onSave).toHaveBeenCalledTimes(2)
    expect(onSave.mock.calls[1][1]).toBe(onSave.mock.calls[0][1])
    expect(result.current.saveStatus).toBe('saved')
  })
})
