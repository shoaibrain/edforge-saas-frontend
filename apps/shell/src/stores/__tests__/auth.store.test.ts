/**
 * The auth snapshot lives in localStorage (not a cookie that rides every /api
 * request) and carries only what the route guard needs.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@edforge/auth', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  subscribeToAuthChanges: vi.fn(),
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
