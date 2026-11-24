import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const signOut = vi.fn()
vi.mock('aws-amplify/auth', () => ({ signOut: () => signOut() }))

import { isSessionRevokedError } from './session-revoked'

const revoked = { response: { status: 401, data: { statusCode: 401, message: 'Session has been revoked' } } }
const expired = { response: { status: 401, data: { message: 'Unauthorized' } } }

async function freshModule() {
  vi.resetModules()
  return import('./session-revoked')
}

describe('isSessionRevokedError', () => {
  it('recognises only the 401 "Session has been revoked"', () => {
    expect(isSessionRevokedError(revoked)).toBe(true)
    expect(isSessionRevokedError(expired)).toBe(false)
    expect(isSessionRevokedError({ response: { status: 403, data: { message: 'Session has been revoked' } } })).toBe(false)
    expect(isSessionRevokedError(new Error('x'))).toBe(false)
  })
})

describe('onUnauthorized', () => {
  let location: { pathname: string; href: string }

  beforeEach(() => {
    signOut.mockReset().mockResolvedValue(undefined)
    sessionStorage.clear()
    localStorage.setItem('edforge-auth', '{"state":{"isAuthenticated":true}}')
    location = { pathname: '/finance/invoices', href: '' }
    vi.stubGlobal('location', location)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('on an expired or invalid token, signs out, clears the auth snapshot, marks the session invalid and goes to the login page', async () => {
    const { onUnauthorized } = await freshModule()
    await onUnauthorized(expired)
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('edforge-auth')).toBeNull()
    expect(sessionStorage.getItem('edforge-session-invalidated')).toBe('true')
    expect(location.href).toBe('/login')
  })

  it('on a revoked session, goes to the login page with the reason', async () => {
    const { onUnauthorized } = await freshModule()
    await onUnauthorized(revoked)
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(location.href).toBe('/login?reason=revoked')
  })

  it('signs out once when several requests fail together', async () => {
    const { onUnauthorized } = await freshModule()
    await Promise.all([onUnauthorized(expired), onUnauthorized(expired), onUnauthorized(revoked)])
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(location.href).toBe('/login')
  })

  it('still goes to the login page when the Cognito sign-out fails', async () => {
    signOut.mockRejectedValue(new Error('network'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { onUnauthorized } = await freshModule()
    await onUnauthorized(expired)
    expect(localStorage.getItem('edforge-auth')).toBeNull()
    expect(location.href).toBe('/login')
  })

  it('cleans up without a redirect when already on the login page, and handles the next 401 too', async () => {
    location.pathname = '/login'
    const { onUnauthorized } = await freshModule()
    await onUnauthorized(expired)
    expect(localStorage.getItem('edforge-auth')).toBeNull()
    expect(location.href).toBe('')
    await onUnauthorized(expired)
    expect(signOut).toHaveBeenCalledTimes(2)
  })

  it('leaves a 401 alone while the user is signing out on purpose', async () => {
    const fresh = await freshModule()
    expect(fresh.isSigningOut()).toBe(false)
    fresh.beginSignOut()
    expect(fresh.isSigningOut()).toBe(true)
    await fresh.onUnauthorized(revoked)
    await fresh.onUnauthorized(expired)
    expect(signOut).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('edforge-session-invalidated')).toBeNull()
    expect(localStorage.getItem('edforge-auth')).not.toBeNull()
    expect(location.href).toBe('')
  })
})
