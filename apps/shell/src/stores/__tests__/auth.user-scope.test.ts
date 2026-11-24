/**
 * S-7: the query cache is shared by every app, so a sign-out or a different
 * person signing in must drop it; otherwise the next person on the browser
 * sees the previous person's data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let authListener: ((event: string) => void) | undefined
let signedInAs = 'teacher-1'

vi.mock('@edforge/auth', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  logout: vi.fn().mockResolvedValue(undefined),
  beginSignOut: vi.fn(),
  isAuthenticated: vi.fn(async () => true),
  getIdTokenPayload: vi.fn(async () => ({ sub: signedInAs })),
  mapCognitoToUserIdentity: (payload: { sub: string }) => ({
    id: payload.sub,
    email: '',
    name: '',
    globalRole: 'StandardUser',
    tenantId: 'tenant-1',
    assignments: {},
  }),
  subscribeToAuthChanges: (listener: (event: string) => void) => {
    authListener = listener
  },
}))
vi.mock('../../services/users.service', () => ({ revokeSession: vi.fn() }))

async function load() {
  vi.resetModules()
  const { useAuthStore } = await import('../auth.store')
  const { queryClient } = await import('../../lib/query-client')
  const { useRecentlyVisitedStore } = await import('../../hooks/useRecentlyVisited')
  return { useAuthStore, queryClient, useRecentlyVisitedStore }
}

const CLASSROOMS = ['classrooms', 'school-1', 'year-1']

describe('per-person state on sign-out and sign-in', () => {
  const realLocation = window.location

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    signedInAs = 'teacher-1'
    Object.defineProperty(window, 'location', { configurable: true, value: { href: '', pathname: '/home' } })
  })

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
  })

  it('drops the cache, recent pages and acknowledgements when signing out', async () => {
    const { useAuthStore, queryClient, useRecentlyVisitedStore } = await load()
    await useAuthStore.getState().initializeAuth()
    queryClient.setQueryData(CLASSROOMS, { total: 0 })
    useRecentlyVisitedStore.getState().addPage({ path: '/academics/classrooms', title: 'Classrooms', icon: 'BookOpen', module: 'academics' })
    localStorage.setItem('edforge.signal-acks', JSON.stringify({ 'people.noSystemAccess': 1 }))

    await useAuthStore.getState().logout()

    expect(queryClient.getQueryData(CLASSROOMS)).toBeUndefined()
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
    expect(useRecentlyVisitedStore.getState().pages).toEqual([])
    expect(localStorage.getItem('edforge.signal-acks')).toBeNull()
  })

  it('drops the cache when Cognito reports a sign-out that does not reload the page', async () => {
    const { useAuthStore, queryClient } = await load()
    await useAuthStore.getState().initializeAuth()
    queryClient.setQueryData(CLASSROOMS, { total: 0 })

    authListener?.('signedOut')

    expect(queryClient.getQueryData(CLASSROOMS)).toBeUndefined()
  })

  it('drops the cache when a different person signs in, and keeps it for the same person', async () => {
    const { useAuthStore, queryClient } = await load()
    await useAuthStore.getState().initializeAuth()
    queryClient.setQueryData(CLASSROOMS, { total: 0 })

    await useAuthStore.getState().initializeAuth()
    expect(queryClient.getQueryData(CLASSROOMS)).toEqual({ total: 0 })

    signedInAs = 'admin-1'
    await useAuthStore.getState().initializeAuth()
    expect(queryClient.getQueryData(CLASSROOMS)).toBeUndefined()
    expect(useAuthStore.getState().user?.id).toBe('admin-1')
  })

  it('drops the cache when the restored sign-in belongs to someone else', async () => {
    localStorage.setItem(
      'edforge-auth',
      JSON.stringify({ state: { isAuthenticated: true, user: { id: 'teacher-1', tenantId: 'tenant-1', globalRole: 'StandardUser' } }, version: 0 }),
    )
    const { useAuthStore, queryClient } = await load()
    queryClient.setQueryData(CLASSROOMS, { total: 0 })
    signedInAs = 'admin-1'

    await useAuthStore.getState().initializeAuth()

    expect(queryClient.getQueryData(CLASSROOMS)).toBeUndefined()
  })
})
