import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { attendanceDraftKey, purgeUserScopedStorage, registerDraftSender, setStorageOwnerSource, type StorageOwner } from '../user-storage'
import {
  getWaitingSaveCounts,
  getWaitingSaves,
  notifyWaitingSaves,
  registerWaitingSource,
  sendWaitingSavesNow,
  useWaitingSave,
  useWaitingSaveCount,
  type WaitingSave,
} from '../waiting-saves'

const ASHA: StorageOwner = { userId: 'u-asha', tenantId: 't-scoggins' }
let who: StorageOwner | null = ASHA

function keepRollCall(sectionId: string, extra: Record<string, unknown> = {}, owner: StorageOwner = ASHA) {
  localStorage.setItem(
    attendanceDraftKey('sch-1', sectionId, '2026-12-16'),
    JSON.stringify({ entries: [{ studentId: 's1', status: 'absent' }, { studentId: 's2', status: 'present' }], dirty: true, owner, lastSavedAt: 1, ...extra }),
  )
  notifyWaitingSaves()
}

beforeEach(() => {
  localStorage.clear()
  who = ASHA
  setStorageOwnerSource(() => who)
  notifyWaitingSaves()
})
afterEach(() => {
  setStorageOwnerSource(() => null)
  localStorage.clear()
})

describe('waiting saves', () => {
  it('counts this person\'s unsent roll calls straight from storage, waiting and parked, and no one else\'s', () => {
    keepRollCall('sec-7b')
    keepRollCall('sec-5a', { parked: { status: 422, code: 'SECTION_CLOSED' } })
    keepRollCall('sec-9c', {}, { userId: 'u-ben', tenantId: 't-scoggins' })
    expect(getWaitingSaveCounts()).toEqual({ waiting: 1, parked: 1, total: 2 })
    const parked = getWaitingSaves().find((s) => s.status === 'parked')
    expect(parked).toMatchObject({ kind: 'StudentSectionAttendanceEvent', rows: 2, subject: { sectionId: 'sec-5a', date: '2026-12-16' }, reason: { code: 'SECTION_CLOSED' } })
  })

  it('adds what each registered source reports; a sent save is not counted', () => {
    const items: WaitingSave[] = [
      { id: 'a', source: 'test', kind: 'Payment', status: 'waiting' },
      { id: 'b', source: 'test', kind: 'Payment', status: 'sending' },
      { id: 'c', source: 'test', kind: 'Payment', status: 'sent', sentAt: 2 },
    ]
    const off = registerWaitingSource('test', () => items)
    expect(getWaitingSaveCounts()).toEqual({ waiting: 2, parked: 0, total: 2 })
    off()
    expect(getWaitingSaveCounts().total).toBe(0)
  })

  it('the hooks follow changes, and a purge empties them', () => {
    const count = renderHook(() => useWaitingSaveCount())
    const one = renderHook(() => useWaitingSave(attendanceDraftKey('sch-1', 'sec-7b', '2026-12-16')))
    expect(count.result.current).toBe(0)
    act(() => keepRollCall('sec-7b'))
    expect(count.result.current).toBe(1)
    expect(one.result.current?.status).toBe('waiting')
    act(() => {
      who = null
      purgeUserScopedStorage()
    })
    expect(count.result.current).toBe(0)
    expect(one.result.current).toBeUndefined()
  })

  it('Send now runs every registered sender and resolves with what is still not sent', async () => {
    keepRollCall('sec-7b')
    const send = vi.fn(async () => {
      localStorage.removeItem(attendanceDraftKey('sch-1', 'sec-7b', '2026-12-16'))
    })
    const off = registerDraftSender(send)
    await expect(sendWaitingSavesNow(1000)).resolves.toBe(0)
    expect(send).toHaveBeenCalledTimes(1)
    expect(getWaitingSaveCounts().total).toBe(0)
    off()
  })
})
