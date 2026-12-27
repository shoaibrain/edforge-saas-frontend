import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fakeLocation = { pathname: '/settings/security', href: '' }

vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn() } }))
// No tokens left: a 401 that renewal cannot answer.
vi.mock('aws-amplify/auth', () => ({ signOut: vi.fn().mockResolvedValue(undefined), fetchAuthSession: vi.fn().mockResolvedValue({}) }))
vi.mock('../../stores/auth.store', () => ({
  useAuthStore: {
    // ProtectedLayout reacts to the cleared state by navigating to /login before signOut resolves.
    setState: vi.fn(() => {
      fakeLocation.pathname = '/login'
    }),
  },
}))

function rejectWith(status: number, message: string) {
  return (config: unknown) =>
    Promise.reject(Object.assign(new Error(`status ${status}`), { config, isAxiosError: true, response: { status, data: { message }, config } }))
}

describe('shell API client, 401 handling', () => {
  const realLocation = window.location

  beforeEach(() => {
    vi.resetModules()
    fakeLocation.pathname = '/settings/security'
    fakeLocation.href = ''
    Object.defineProperty(window, 'location', { configurable: true, value: fakeLocation })
  })

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
  })

  it('sends a revoked session to /login with the reason, even after the layout already moved to /login', async () => {
    const { api } = await import('../api')
    await expect(api.get('/users/me/security', { adapter: rejectWith(401, 'Session has been revoked') })).rejects.toThrow()
    expect(fakeLocation.href).toBe('/login?reason=revoked')
  })

  it('clears the persisted auth snapshot', async () => {
    localStorage.setItem('edforge-auth', '{"state":{"isAuthenticated":true}}')
    const { api } = await import('../api')
    await expect(api.get('/users/me', { adapter: rejectWith(401, 'Unauthorized') })).rejects.toThrow()
    expect(localStorage.getItem('edforge-auth')).toBeNull()
  })

  it('leaves a 401 alone while the user is signing out on purpose', async () => {
    ;(await import('@edforge/auth')).beginSignOut()
    const { api } = await import('../api')
    await expect(api.delete('/users/u/security/sessions/s', { adapter: rejectWith(401, 'Session has been revoked') })).rejects.toThrow()
    expect(fakeLocation.href).toBe('')
  })

  it('leaves a 401 alone when the user was already on the login page', async () => {
    fakeLocation.pathname = '/login'
    const { api } = await import('../api')
    await expect(api.get('/users/me', { adapter: rejectWith(401, 'Unauthorized') })).rejects.toThrow()
    expect(fakeLocation.href).toBe('')
  })
})
