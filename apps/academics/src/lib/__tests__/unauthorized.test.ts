import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const signOut = vi.fn()
vi.mock('aws-amplify/auth', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchAuthSession: async () => ({}),
  signOut: () => signOut(),
}))

function rejectWith(status: number, message: string) {
  const error = Object.assign(new Error(`Request failed with status code ${status}`), {
    isAxiosError: true,
    response: { status, data: { statusCode: status, message } },
  })
  return { error, adapter: async () => Promise.reject(error) }
}

describe('academics API client on a 401', () => {
  let location: { pathname: string; href: string }

  beforeEach(() => {
    vi.resetModules()
    signOut.mockReset().mockResolvedValue(undefined)
    sessionStorage.clear()
    localStorage.setItem('edforge-auth', '{"state":{"isAuthenticated":true}}')
    location = { pathname: '/academics/students', href: '' }
    vi.stubGlobal('location', location)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('on an expired or invalid token, clears the auth snapshot, signs out and goes to the login page', async () => {
    const { api } = await import('../api')
    const { error, adapter } = rejectWith(401, 'Unauthorized')
    await expect(api.get('/x', { adapter })).rejects.toBe(error)
    expect(localStorage.getItem('edforge-auth')).toBeNull()
    expect(sessionStorage.getItem('edforge-session-invalidated')).toBe('true')
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(location.href).toBe('/login')
  })

  it('on a revoked session, goes to the login page with the reason', async () => {
    const { api } = await import('../api')
    const { error, adapter } = rejectWith(401, 'Session has been revoked')
    await expect(api.get('/x', { adapter })).rejects.toBe(error)
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(location.href).toBe('/login?reason=revoked')
  })

  it('cleans up without a redirect when already on the login page', async () => {
    location.pathname = '/login'
    const { api } = await import('../api')
    const { error, adapter } = rejectWith(401, 'Unauthorized')
    await expect(api.get('/x', { adapter })).rejects.toBe(error)
    expect(localStorage.getItem('edforge-auth')).toBeNull()
    expect(location.href).toBe('')
  })

  it('leaves a 401 alone while the user is signing out on purpose', async () => {
    const { api } = await import('../api')
    ;(await import('@edforge/auth')).beginSignOut()
    const { error, adapter } = rejectWith(401, 'Unauthorized')
    await expect(api.get('/x', { adapter })).rejects.toBe(error)
    expect(signOut).not.toHaveBeenCalled()
    expect(localStorage.getItem('edforge-auth')).not.toBeNull()
    expect(location.href).toBe('')
  })
})
