import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import type { AccountCensus } from '@/lib/users-access'

const state = vi.hoisted(() => ({
  role: 'TenantAdmin',
  census: { kind: 'loading' } as AccountCensus,
  mfaOn: true,
  censusEnabled: [] as boolean[],
}))

vi.mock('../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { globalRole: state.role } }),
}))
vi.mock('../useUsers', () => ({
  useAccountCensus: (enabled: boolean) => {
    state.censusEnabled.push(enabled)
    return enabled ? state.census : { kind: 'loading' }
  },
}))
vi.mock('../useMfa', () => ({
  useMfaPreference: (enabled: boolean) => ({ isSuccess: enabled, data: { enabled: state.mfaOn ? ['TOTP'] : [] } }),
  isTotpOn: (p: { enabled: string[] }) => p.enabled.includes('TOTP'),
}))

import { useAccessSignals } from '../useAccessSignals'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  state.role = 'TenantAdmin'
  state.census = { kind: 'counted', counts: { people: 63, active: 15, invited: 13, expired: 24, disabled: 11 } }
  state.mfaOn = true
  state.censusEnabled = []
})

describe('useAccessSignals — the old Settings "to check", on Home', () => {
  it('waits for idle before reading, then flags expired invitations for an admin', async () => {
    const navigate = vi.fn()
    const { result } = renderHook(() => useAccessSignals(navigate))
    expect(state.censusEnabled[0]).toBe(false)
    await waitFor(() => expect(result.current).toHaveLength(1))
    expect(result.current[0]).toMatchObject({ id: 'access.invites-expired', severity: 'warn', title: '24 invitations have expired' })
    result.current[0].fix!.onAction()
    expect(navigate).toHaveBeenCalledWith('/settings/access?account=expired')
  })

  it('flags the viewer’s own two-step sign-in when it is off', async () => {
    state.mfaOn = false
    state.role = 'StandardUser'
    const { result } = renderHook(() => useAccessSignals(vi.fn()))
    await waitFor(() => expect(result.current.map((s) => s.id)).toEqual(['security.two-step-off']))
  })

  it('stays quiet when nothing needs a look', async () => {
    state.census = { kind: 'counted', counts: { people: 5, active: 5, invited: 0, expired: 0, disabled: 0 } }
    const { result } = renderHook(() => useAccessSignals(vi.fn()))
    await waitFor(() => expect(state.censusEnabled).toContain(true))
    expect(result.current).toEqual([])
  })
})
