import { afterEach, describe, expect, it } from 'vitest'
import { AUTH_STORAGE_KEY, clearPersistedAuth, dropLegacyAuthCookie } from './persisted-auth'

function cookieNames(): string[] {
  return document.cookie
    .split(';')
    .map((c) => c.trim().split('=')[0])
    .filter(Boolean)
}

describe('persisted auth snapshot', () => {
  afterEach(() => {
    localStorage.clear()
    for (const name of cookieNames()) document.cookie = `${name}=; path=/; max-age=0`
  })

  it('clears the snapshot from localStorage', () => {
    localStorage.setItem(AUTH_STORAGE_KEY, '{"state":{"isAuthenticated":true}}')
    localStorage.setItem('edforge-theme', 'dark')
    clearPersistedAuth()
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem('edforge-theme')).toBe('dark')
  })

  it('deletes the old auth cookie and leaves other cookies alone', () => {
    document.cookie = `${AUTH_STORAGE_KEY}=${encodeURIComponent('{"state":{}}')}; path=/`
    document.cookie = 'edforge-app=x; path=/'
    dropLegacyAuthCookie()
    expect(cookieNames()).not.toContain(AUTH_STORAGE_KEY)
    expect(cookieNames()).toContain('edforge-app')
  })
})
