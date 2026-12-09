/**
 * S1-19: signing out deletes every CacheStorage entry but this build's
 * precache and tells the worker to do the same (PURGE), so nothing a person
 * loaded is served to the next one on the device.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@edforge/auth', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  logout: vi.fn().mockResolvedValue(undefined),
  beginSignOut: vi.fn(),
  isAuthenticated: vi.fn(async () => true),
  getIdTokenPayload: vi.fn(async () => ({ sub: 'teacher-1' })),
  mapCognitoToUserIdentity: (payload: { sub: string }) => ({
    id: payload.sub,
    email: '',
    name: '',
    globalRole: 'StandardUser',
    tenantId: 'tenant-1',
    assignments: {},
  }),
  subscribeToAuthChanges: vi.fn(),
}))
vi.mock('../../services/users.service', () => ({ revokeSession: vi.fn() }))

import { buildId } from '../../lib/build-id'
import { precacheName, runtimeName } from '../strategy'

function fakeCaches(names: string[]) {
  const store = new Set(names)
  return {
    store,
    keys: vi.fn(async () => [...store]),
    delete: vi.fn(async (n: string) => store.delete(n)),
  }
}

describe('sign-out purges the runtime caches (S1-19)', () => {
  const realLocation = window.location
  const build = buildId()
  let caches: ReturnType<typeof fakeCaches>
  let postMessage: ReturnType<typeof vi.fn>

  beforeEach(() => {
    localStorage.clear()
    caches = fakeCaches([precacheName(build), runtimeName(build), runtimeName('old'), precacheName('old')])
    vi.stubGlobal('caches', caches)
    postMessage = vi.fn()
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { controller: { postMessage } } })
    Object.defineProperty(window, 'location', { configurable: true, value: { href: '', pathname: '/home' } })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, 'serviceWorker')
    Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
  })

  it('leaves only this build\'s precache, tells the worker, then reloads', async () => {
    vi.resetModules()
    const { useAuthStore } = await import('../../stores/auth.store')
    await useAuthStore.getState().initializeAuth()

    await useAuthStore.getState().signOut()

    expect([...caches.store]).toEqual([precacheName(build)])
    expect(postMessage).toHaveBeenCalledWith({ type: 'PURGE' })
    expect(window.location.href).toBe('/')
  })

  it('never blocks sign-out: a CacheStorage that fails or hangs is given up on', async () => {
    const { purgeRuntimeCaches } = await import('../register')
    vi.stubGlobal('caches', { keys: async () => Promise.reject(new Error('blocked')), delete: vi.fn() })
    await expect(purgeRuntimeCaches(build)).resolves.toEqual([])
    vi.stubGlobal('caches', { keys: () => new Promise(() => {}), delete: vi.fn() })
    await expect(purgeRuntimeCaches(build, 10)).resolves.toEqual([])
  })

  it('does nothing where the browser has no CacheStorage', async () => {
    const { purgeRuntimeCaches } = await import('../register')
    vi.stubGlobal('caches', undefined)
    await expect(purgeRuntimeCaches(build)).resolves.toEqual([])
  })
})
