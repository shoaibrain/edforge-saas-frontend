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

// H5 (S1-10): what a person kept on this device goes with them.
const ROLL = 'attendance:school-1:sec-1:2026-12-06'
const MARKS = 'exam-marks:ex-1:ec-1:6'
const teacher = { userId: 'teacher-1', tenantId: 'tenant-1' }
const unsentRoll = (owner: unknown = teacher) => JSON.stringify({ entries: [{ studentId: 's1', status: 'absent', notes: '' }], lastSavedAt: null, dirty: true, owner })

describe('drafts on sign-out and on a switch of user (S1-10)', () => {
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

  it('leaves no draft or user-scoped key behind after signing out; theme and language stay', async () => {
    const { useAuthStore } = await load()
    await useAuthStore.getState().initializeAuth()
    localStorage.setItem(ROLL, JSON.stringify({ entries: [], lastSavedAt: 1, dirty: false, owner: teacher }))
    localStorage.setItem(MARKS, JSON.stringify({ edits: { e1: { total: '40' } }, at: Date.now(), owner: teacher }))
    localStorage.setItem('edforge-active-school-teacher-1', 'school-1')
    sessionStorage.setItem('payment_verified_cs_1', '{}')
    localStorage.setItem('edforge-theme', 'dark')
    localStorage.setItem('edforge-language', 'ne')

    await useAuthStore.getState().signOut()

    for (const k of [ROLL, MARKS, 'edforge-active-school-teacher-1']) expect(localStorage.getItem(k)).toBeNull()
    expect(sessionStorage.getItem('payment_verified_cs_1')).toBeNull()
    expect(localStorage.getItem('edforge-theme')).toBe('dark')
    expect(localStorage.getItem('edforge-language')).toBe('ne')
    expect(window.location.href).toBe('/')
  })

  it('stamps drafts with the signed-in user and tenant, and ignores another user\'s draft', async () => {
    const { useAuthStore } = await load()
    await useAuthStore.getState().initializeAuth()
    const { draftOwner, isOwnDraft } = await import('@edforge/config/user-storage')
    expect(draftOwner()).toEqual(teacher)
    expect(isOwnDraft({ owner: teacher })).toBe(true)
    expect(isOwnDraft({ owner: { userId: 'admin-1', tenantId: 'tenant-1' } })).toBe(false)
    expect(isOwnDraft({ owner: { userId: 'teacher-1', tenantId: 'tenant-2' } })).toBe(false)
    expect(isOwnDraft({})).toBe(false)
  })

  it('drops the previous person\'s drafts when someone else signs in, and keeps their own', async () => {
    localStorage.setItem(ROLL, unsentRoll())
    localStorage.setItem(MARKS, JSON.stringify({ edits: {}, at: Date.now(), owner: { userId: 'admin-1', tenantId: 'tenant-1' } }))
    const { useAuthStore } = await load()
    await useAuthStore.getState().initializeAuth()
    expect(localStorage.getItem(ROLL)).not.toBeNull()
    expect(localStorage.getItem(MARKS)).toBeNull()

    signedInAs = 'admin-1'
    await useAuthStore.getState().initializeAuth()
    expect(localStorage.getItem(ROLL)).toBeNull()
  })

  it('keeps the drafts when the session merely ends (an expired token), for the same person signing back in', async () => {
    const { useAuthStore } = await load()
    await useAuthStore.getState().initializeAuth()
    localStorage.setItem(ROLL, unsentRoll())
    localStorage.setItem('edforge-active-school-teacher-1', 'school-1')

    authListener?.('signedOut')

    expect(localStorage.getItem(ROLL)).not.toBeNull()
    expect(localStorage.getItem('edforge-active-school-teacher-1')).toBeNull()
  })

  it('asks before signing out over roll calls it could not send, and signs out only when told to', async () => {
    const { useAuthStore } = await load()
    await useAuthStore.getState().initializeAuth()
    localStorage.setItem(ROLL, unsentRoll())

    await useAuthStore.getState().signOut()
    expect(useAuthStore.getState().unsentOnSignOut).toBe(1)
    expect(useAuthStore.getState().user?.id).toBe('teacher-1')
    expect(localStorage.getItem(ROLL)).not.toBeNull()
    expect(window.location.href).toBe('')

    useAuthStore.getState().cancelSignOut()
    expect(useAuthStore.getState().unsentOnSignOut).toBeNull()

    await useAuthStore.getState().signOut()
    await useAuthStore.getState().logout()
    expect(localStorage.getItem(ROLL)).toBeNull()
    expect(useAuthStore.getState().unsentOnSignOut).toBeNull()
  })

  it('sends the unsent roll calls first, and signs straight out when they go', async () => {
    const { useAuthStore } = await load()
    const { registerDraftSender } = await import('@edforge/config/user-storage')
    await useAuthStore.getState().initializeAuth()
    localStorage.setItem(ROLL, unsentRoll())
    const send = vi.fn(async () => {
      localStorage.setItem(ROLL, JSON.stringify({ entries: [], lastSavedAt: 1, dirty: false, owner: teacher }))
    })
    const unregister = registerDraftSender(send)
    try {
      await useAuthStore.getState().signOut()
    } finally {
      unregister()
    }
    expect(send).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState().unsentOnSignOut).toBeNull()
    expect(window.location.href).toBe('/')
    expect(localStorage.getItem(ROLL)).toBeNull()
  })
})
