import { describe, it, expect, vi, beforeEach } from 'vitest'

const signOut = vi.fn()
vi.mock('aws-amplify/auth', () => ({ signOut: () => signOut() }))

import { isSessionRevokedError, onSessionRevoked } from './session-revoked'

const revoked = { response: { status: 401, data: { statusCode: 401, message: 'Session has been revoked' } } }

describe('revoked session', () => {
  beforeEach(() => signOut.mockReset().mockResolvedValue(undefined))

  it('recognises only the 401 "Session has been revoked"', () => {
    expect(isSessionRevokedError(revoked)).toBe(true)
    expect(isSessionRevokedError({ response: { status: 401, data: { message: 'Unauthorized' } } })).toBe(false)
    expect(isSessionRevokedError({ response: { status: 403, data: { message: 'Session has been revoked' } } })).toBe(false)
    expect(isSessionRevokedError(new Error('x'))).toBe(false)
  })

  it('signs out, clears the auth snapshot, marks the session invalid and goes to the login page with the reason', async () => {
    const location = { href: '' }
    vi.stubGlobal('location', location)
    localStorage.setItem('edforge-auth', '{"state":{"isAuthenticated":true}}')
    await onSessionRevoked()
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('edforge-auth')).toBeNull()
    expect(sessionStorage.getItem('edforge-session-invalidated')).toBe('true')
    expect(location.href).toBe('/login?reason=revoked')
    vi.unstubAllGlobals()
  })

  it('leaves a 401 alone while the user is signing out on purpose', async () => {
    vi.resetModules()
    const fresh = await import('./session-revoked')
    const location = { href: '' }
    vi.stubGlobal('location', location)
    sessionStorage.clear()
    expect(fresh.isSigningOut()).toBe(false)
    fresh.beginSignOut()
    expect(fresh.isSigningOut()).toBe(true)
    await fresh.onSessionRevoked()
    expect(signOut).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('edforge-session-invalidated')).toBeNull()
    expect(location.href).toBe('')
    vi.unstubAllGlobals()
  })
})
