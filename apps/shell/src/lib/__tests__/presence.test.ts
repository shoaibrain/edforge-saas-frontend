import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { AxiosError, type AxiosResponse } from 'axios'
import { presenceLabel, isOnlineNow } from '../presence'

vi.mock('@/lib/api', () => ({
  apiPut: vi.fn(),
}))

import { apiPut } from '@/lib/api'
import { resetPresenceHeartbeatForTest, usePresenceHeartbeat } from '@/hooks/usePresence'

const mockPut = apiPut as ReturnType<typeof vi.fn>

describe('presenceLabel (#1156)', () => {
  const now = Date.parse('2026-12-15T12:00:00.000Z') // 5:45 PM NPT (2083-08-29 / 29 Mangsir)

  it('returns onlineNow for < 3 min', () => {
    const res = presenceLabel({ lastSeenAt: '2026-12-15T11:58:00.000Z', now })
    expect(res).toEqual({ kind: 'online', isOnline: true, key: 'onlineNow' })
    expect(isOnlineNow('2026-12-15T11:58:00.000Z', now)).toBe(true)
    expect(isOnlineNow('2026-12-15T11:55:00.000Z', now)).toBe(false)
  })

  it('returns minutesAgo for < 60 min', () => {
    const res = presenceLabel({ lastSeenAt: '2026-12-15T11:45:00.000Z', now })
    expect(res).toEqual({ kind: 'minutes', isOnline: false, key: 'minutesAgo', values: { count: 15 } })
  })

  it('returns hoursAgo for < 24 h on the same school day', () => {
    const res = presenceLabel({ lastSeenAt: '2026-12-15T09:00:00.000Z', now, timeZone: 'Asia/Kathmandu' })
    expect(res).toEqual({ kind: 'hours', isOnline: false, key: 'hoursAgo', values: { count: 3 } })
  })

  it('returns yesterday with time for the previous school day', () => {
    const res = presenceLabel({ lastSeenAt: '2026-12-14T10:25:00.000Z', now, timeZone: 'Asia/Kathmandu', language: 'en' })
    expect(res.kind).toBe('yesterday')
    expect(res.key).toBe('yesterday')
    expect(res.values?.time).toMatch(/4:10\s?PM/i)
  })

  it('returns weekday within 7 days', () => {
    const res = presenceLabel({ lastSeenAt: '2026-12-11T10:00:00.000Z', now, timeZone: 'Asia/Kathmandu', language: 'en' })
    expect(res).toEqual({ kind: 'weekday', isOnline: false, text: 'Friday' })
  })

  it('returns BS + AD date parts for older timestamps', () => {
    const res = presenceLabel({
      lastSeenAt: '2026-11-24T06:00:00.000Z',
      now,
      calendar: 'bikram_sambat',
      timeZone: 'Asia/Kathmandu',
      language: 'en',
    })
    expect(res.kind).toBe('older')
    expect(res.dateParts?.primary).toMatch(/Mangsir/)
    expect(res.dateParts?.secondary).toMatch(/Nov/)
  })

  it('returns never, invited days, and expired when never opened', () => {
    expect(presenceLabel({ now, accountStatus: 'active' })).toEqual({ kind: 'never', isOnline: false, key: 'never' })
    expect(presenceLabel({ now, accountStatus: 'expired' })).toEqual({ kind: 'expired', isOnline: false, key: 'expired' })
    expect(presenceLabel({ now, accountStatus: 'invited', lastInvitedAt: '2026-12-12T12:00:00.000Z' })).toEqual({
      kind: 'invited',
      isOnline: false,
      key: 'invitedDays',
      values: { count: 3 },
    })
  })

  it('returns only band wording when coarse is true, never a time', () => {
    expect(presenceLabel({ lastSeenAt: '2026-12-15T11:59:00.000Z', coarse: true, band: 'today', now })).toEqual({
      kind: 'coarse',
      isOnline: false,
      key: 'coarseToday',
    })
    expect(presenceLabel({ coarse: true, band: 'week', now })).toEqual({
      kind: 'coarse',
      isOnline: false,
      key: 'coarseWeek',
    })
    expect(presenceLabel({ coarse: true, band: 'never', now })).toEqual({
      kind: 'coarse',
      isOnline: false,
      key: 'coarseNever',
    })
  })
})

describe('usePresenceHeartbeat (#1156)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetPresenceHeartbeatForTest()
    mockPut.mockReset()
    mockPut.mockResolvedValue({})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  const show = (state: DocumentVisibilityState) => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }

  it('waits 20 to 40 s for a page\'s first beat, then beats every 150 s', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    renderHook(() => usePresenceHeartbeat(true))
    await wait(29_999)
    expect(mockPut).not.toHaveBeenCalled()
    await wait(1)
    expect(mockPut).toHaveBeenCalledWith('/users/me?view=presence', {}, { meta: { gracefulDegradation: true } })
    await wait(149_999)
    expect(mockPut).toHaveBeenCalledTimes(1)
    await wait(1)
    expect(mockPut).toHaveBeenCalledTimes(2)
  })

  it('beats at once when a tab is shown again, and not while it is hidden', async () => {
    renderHook(() => usePresenceHeartbeat(true))
    await wait(40_000)
    show('hidden')
    await wait(600_000)
    expect(mockPut).toHaveBeenCalledTimes(1)
    show('visible')
    expect(mockPut).toHaveBeenCalledTimes(2)
  })

  it('stops retrying permanently for the session after a 404/403', async () => {
    mockPut.mockRejectedValueOnce(
      new AxiosError('Not Found', 'ERR_BAD_REQUEST', undefined, undefined, { status: 404, data: {} } as AxiosResponse),
    )
    const { rerender } = renderHook(({ enabled }) => usePresenceHeartbeat(enabled), { initialProps: { enabled: true } })
    await wait(40_000)
    expect(mockPut).toHaveBeenCalledTimes(1)

    rerender({ enabled: false })
    rerender({ enabled: true })
    await wait(600_000)
    expect(mockPut).toHaveBeenCalledTimes(1)
  })

  it('sends one heartbeat when the effect mounts twice at once (StrictMode)', async () => {
    const first = renderHook(() => usePresenceHeartbeat(true))
    first.unmount()
    renderHook(() => usePresenceHeartbeat(true))
    await wait(40_000)
    expect(mockPut).toHaveBeenCalledTimes(1)
  })
})
