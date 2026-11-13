/**
 * FIN-3.1 review: "today" is the school's day only once the tenant's settings
 * are in. Before that, and when their load failed, the seed's UTC is not the
 * school's zone, so the device's own day stands in.
 *
 * The device zone is forced to UTC here so a Kathmandu-zoned test runner
 * cannot make the browser's day and the school's day agree by accident.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { FinanceSettingsStatusContext } from '../../layouts/settings-status'

const h = vi.hoisted(() => ({ ready: false, timezone: 'UTC' as string | undefined }))

vi.mock('../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ timezone: h.timezone }),
  useFinanceSettingsReady: () => h.ready,
}))

import { useSchoolToday } from '../useSchoolToday'

const originalTz = process.env.TZ

beforeEach(() => {
  process.env.TZ = 'UTC'
  vi.useFakeTimers({ toFake: ['Date'] })
  // 19:00 UTC on 12 Nov is already 00:45 on 13 Nov at a Kathmandu school.
  vi.setSystemTime(new Date('2026-11-12T19:00:00Z'))
  h.ready = false
  h.timezone = 'UTC'
})

afterEach(() => {
  vi.useRealTimers()
  process.env.TZ = originalTz
})

const withStatus = (failed: boolean) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <FinanceSettingsStatusContext.Provider value={{ failed, retry: () => undefined }}>
        {children}
      </FinanceSettingsStatusContext.Provider>
    )
  }

describe('useSchoolToday', () => {
  it("waits for the tenant's settings: until they are in, the device's day stands in", () => {
    h.timezone = 'UTC' // the seed
    const { result, rerender } = renderHook(() => useSchoolToday(), { wrapper: withStatus(false) })
    expect(result.current).toBe('2026-11-12')

    h.ready = true
    h.timezone = 'Asia/Kathmandu'
    rerender()
    expect(result.current).toBe('2026-11-13')
  })

  it("a failed settings load never passes the seed's UTC off as the school's day", () => {
    h.ready = true
    h.timezone = 'Asia/Kathmandu'
    const { result } = renderHook(() => useSchoolToday(), { wrapper: withStatus(true) })
    expect(result.current).toBe('2026-11-12')
  })
})
