/**
 * Regional settings live on the tenant's workspace settings only (backend
 * CLAUDE.md, "Archetype model"). The time zone in particular must be the one
 * the backend's getTenantTimezone reads, so "today" agrees on both sides.
 */
import { describe, it, expect } from 'vitest'
import { renderHook } from '@testing-library/react'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import type { School, WorkspaceSettings } from '@edforge/types'
import { useResolvedSettings } from '../useResolvedSettings'

describe('useResolvedSettings time zone', () => {
  it("is the tenant workspace's time zone", () => {
    const { result } = renderHook(() =>
      useResolvedSettings({
        workspaceSettings: { defaultTimezone: 'Asia/Kathmandu' } as WorkspaceSettings['regional'],
        activeSchool: null,
      }),
    )
    expect(result.current.timezone).toBe('Asia/Kathmandu')
  })

  it('falls back to the system default (UTC) when the tenant has none', () => {
    const { result } = renderHook(() =>
      useResolvedSettings({ workspaceSettings: {} as WorkspaceSettings['regional'], activeSchool: { id: 'school-1' } as School }),
    )
    expect(result.current.timezone).toBe(SYSTEM_DEFAULTS.timezone)
  })

  it("is the device's zone, not the UTC stand-in, while the settings are not loaded", () => {
    const { result } = renderHook(() => useResolvedSettings({ workspaceSettings: null, activeSchool: null }))
    expect(result.current.timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
  })
})

describe('useResolvedSettings currency', () => {
  it("marks the tenant's own currency as configured", () => {
    const { result } = renderHook(() =>
      useResolvedSettings({
        workspaceSettings: { defaultCurrency: 'NPR' } as WorkspaceSettings['regional'],
        activeSchool: null,
      }),
    )
    expect(result.current).toMatchObject({ currency: 'NPR', currencyConfigured: true })
  })

  it('marks the display fallback as not configured, so no write sends it', () => {
    const { result } = renderHook(() => useResolvedSettings({ workspaceSettings: null, activeSchool: null }))
    expect(result.current).toMatchObject({ currency: SYSTEM_DEFAULTS.currency, currencyConfigured: false })
  })
})

describe('settings that could not be read', () => {
  it('marks the stand-in values unread, and only then', () => {
    const none = renderHook(() => useResolvedSettings({ workspaceSettings: null, activeSchool: null }))
    expect(none.result.current.unread).toBe(true)
    const some = renderHook(() => useResolvedSettings({ workspaceSettings: { defaultTimezone: 'Asia/Kathmandu' } as never, activeSchool: null }))
    expect(some.result.current.unread).toBeUndefined()
  })
})
