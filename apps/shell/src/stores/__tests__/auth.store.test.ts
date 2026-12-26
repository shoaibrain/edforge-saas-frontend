/**
 * The auth snapshot lives in localStorage (not a cookie that rides every /api
 * request) and carries only what the route guard needs. Sign-out ends this
 * device's session row on the server, then signs out of Cognito locally.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const amplifyLogout = vi.fn()
const revokeSession = vi.fn()
const calls: string[] = []
const session = vi.hoisted(() => ({ authenticated: false, check: 'signed-out' as 'valid' | 'unreachable' | 'signed-out', listener: (_event: string) => {} }))

vi.mock('@edforge/auth', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  logout: () => {
    calls.push('amplifyLogout')
    return amplifyLogout()
  },
  beginSignOut: () => {
    calls.push('beginSignOut')
  },
  subscribeToAuthChanges: (listener: (event: string) => void) => {
    session.listener = listener
  },
  isAuthenticated: async () => session.authenticated,
  checkSession: async () => session.check,
}))
vi.mock('../../services/users.service', () => ({
  revokeSession: (...args: unknown[]) => {
    calls.push('revokeSession')
    return revokeSession(...args)
  },
}))

const fullUser = {
  id: 'user-1',
  email: 'someone@example.test',
  name: 'Some One',
  displayName: 'Some',
  globalRole: 'StandardUser' as const,
  tenantId: 'tenant-1',
  assignments: { 'school-1': 'Teacher' as const },
  schoolRoles: { 'school-1': ['Teacher' as const] },
}

function cookieNames(): string[] {
  return document.cookie
    .split(';')
    .map((c) => c.trim().split('=')[0])
    .filter(Boolean)
}

async function loadStore() {
  vi.resetModules()
  return (await import('../auth.store')).useAuthStore
}

describe('auth store persistence', () => {
  beforeEach(() => {
    localStorage.clear()
    for (const name of cookieNames()) document.cookie = `${name}=; path=/; max-age=0`
  })

  it('keeps only the guard fields, in localStorage, with no email, name or school roles', async () => {
    const useAuthStore = await loadStore()
    useAuthStore.getState().setUser(fullUser)

    const raw = localStorage.getItem('edforge-auth')
    expect(raw).not.toBeNull()
    expect(JSON.parse(raw!).state).toEqual({
      isAuthenticated: true,
      user: { id: 'user-1', tenantId: 'tenant-1', globalRole: 'StandardUser' },
    })
    expect(raw).not.toContain('someone@example.test')
    expect(raw).not.toContain('Some One')
    expect(raw).not.toContain('school-1')
    expect(cookieNames()).not.toContain('edforge-auth')
  })

  it('restores a signed-in snapshot on load so the route guard passes before Cognito answers', async () => {
    localStorage.setItem(
      'edforge-auth',
      JSON.stringify({ state: { isAuthenticated: true, user: { id: 'user-1', tenantId: 'tenant-1', globalRole: 'TenantAdmin' } }, version: 0 }),
    )
    const state = (await loadStore()).getState()
    expect(state.isAuthenticated).toBe(true)
    expect(state.user).toEqual({ id: 'user-1', tenantId: 'tenant-1', globalRole: 'TenantAdmin', email: '', name: '', assignments: {} })
    expect(state.sessionId).toBeNull()
  })

  it('ignores an incomplete snapshot', async () => {
    localStorage.setItem('edforge-auth', JSON.stringify({ state: { isAuthenticated: true, user: { id: 'user-1' } }, version: 0 }))
    const state = (await loadStore()).getState()
    expect(state.isAuthenticated).toBe(false)
    expect(state.user).toBeNull()
  })

  it('deletes the old edforge-auth cookie on load', async () => {
    document.cookie = `edforge-auth=${encodeURIComponent(JSON.stringify({ state: { user: fullUser, isAuthenticated: true } }))}; path=/`
    expect(cookieNames()).toContain('edforge-auth')
    await loadStore()
    expect(cookieNames()).not.toContain('edforge-auth')
  })
})

describe('auth store sign-out', () => {
  const realLocation = window.location
  const fakeLocation = { href: '', pathname: '/home' }

  beforeEach(() => {
    localStorage.clear()
    calls.length = 0
    amplifyLogout.mockReset().mockResolvedValue(undefined)
    revokeSession.mockReset().mockResolvedValue({ success: true })
    fakeLocation.href = ''
    Object.defineProperty(window, 'location', { configurable: true, value: fakeLocation })
  })

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
  })

  it('ends this session row on the server first, then signs out of Cognito locally', async () => {
    const useAuthStore = await loadStore()
    useAuthStore.getState().setUser(fullUser)
    useAuthStore.getState().setSessionId('session-1')

    await useAuthStore.getState().logout()

    expect(revokeSession).toHaveBeenCalledWith('user-1', 'session-1', expect.objectContaining({ timeout: expect.any(Number) }))
    expect(calls).toEqual(['beginSignOut', 'revokeSession', 'amplifyLogout'])
    const state = useAuthStore.getState()
    expect(state.user).toBeNull()
    expect(state.isAuthenticated).toBe(false)
    expect(state.sessionId).toBeNull()
    expect(fakeLocation.href).toBe('/')
  })

  it('still signs out when the server call fails', async () => {
    revokeSession.mockRejectedValue(new Error('network'))
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const useAuthStore = await loadStore()
    useAuthStore.getState().setUser(fullUser)
    useAuthStore.getState().setSessionId('session-1')

    await useAuthStore.getState().logout()

    expect(amplifyLogout).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
    expect(fakeLocation.href).toBe('/')
  })

  it('skips the server call when this sign-in has no session row', async () => {
    const useAuthStore = await loadStore()
    useAuthStore.getState().setUser(fullUser)

    await useAuthStore.getState().logout()

    expect(revokeSession).not.toHaveBeenCalled()
    expect(amplifyLogout).toHaveBeenCalledTimes(1)
  })
})

describe('opening the app when the token cannot be checked', () => {
  const stored = { state: { isAuthenticated: true, user: { id: 'user-1', tenantId: 'tenant-1', globalRole: 'StandardUser' } }, version: 0 }

  async function open(check: typeof session.check) {
    localStorage.setItem('edforge-auth', JSON.stringify(stored))
    session.check = check
    const useAuthStore = await loadStore()
    await useAuthStore.getState().initializeAuth()
    return useAuthStore.getState()
  }

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('keeps the person signed in while the server is out of reach', async () => {
    expect(await open('unreachable')).toMatchObject({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' }, sessionUnchecked: true })
  })

  it('hides kept names in an open app whose token expired with no signal, until it renews', async () => {
    const useAuthStore = await loadStore()
    useAuthStore.setState({ isAuthenticated: true })
    session.listener('tokenRefresh_unreachable')
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, sessionUnchecked: true })
    session.listener('tokenRefresh')
    expect(useAuthStore.getState().sessionUnchecked).toBe(false)
  })

  it('signs them out when the server says the session is over', async () => {
    expect(await open('signed-out')).toMatchObject({ isAuthenticated: false, user: null, sessionUnchecked: false })
  })
})
