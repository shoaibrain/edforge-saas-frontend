// @vitest-environment node
/**
 * S1-17: the worker's events against a fake scope and CacheStorage: install
 * precaches the shell and its entry chunks only; activate drops other builds;
 * fetch serves pages network first with the shell and offline.html behind
 * them, caches hashed files on first use and leaves API, avatar, AWS and
 * authorised requests alone; SW_KILL deletes everything and unregisters.
 */
import { describe, expect, it, vi } from 'vitest'
import { startWorker, type WorkerScope } from '../worker'

const ORIGIN = 'https://app.edforge.test'
const INDEX = '<html><head><link href="/static/css/index.c1.css" rel="stylesheet"><script defer src="/static/js/index.a1.js"></script></head></html>'

class FakeCache {
  store = new Map<string, Response>()
  key(r: RequestInfo | URL) {
    const u = new URL(typeof r === 'string' ? r : r instanceof URL ? r.href : r.url, ORIGIN)
    return u.pathname + u.search
  }
  async match(r: RequestInfo | URL, opts?: { ignoreSearch?: boolean }) {
    const k = this.key(r)
    const hit = this.store.get(opts?.ignoreSearch ? k.split('?')[0] : k)
    return hit?.clone()
  }
  async put(r: RequestInfo | URL, res: Response) {
    this.store.set(this.key(r), res)
  }
  async addAll(urls: string[]) {
    for (const u of urls) this.store.set(this.key(u), new Response(`body of ${u}`))
  }
}

function fakeScope(fetchImpl: (req: Request) => Promise<Response>) {
  const caches = new Map<string, FakeCache>()
  const handlers: Record<string, (e: unknown) => void> = {}
  const scope = {
    location: { origin: ORIGIN },
    caches: {
      open: async (n: string) => (caches.get(n) ?? caches.set(n, new FakeCache()).get(n)!) as unknown as Cache,
      keys: async () => [...caches.keys()],
      delete: async (n: string) => caches.delete(n),
      has: async (n: string) => caches.has(n),
      match: async () => undefined,
    } as unknown as CacheStorage,
    fetch: vi.fn((input: RequestInfo | URL) => fetchImpl(input instanceof Request ? input : new Request(new URL(String(input), ORIGIN)))),
    skipWaiting: vi.fn(async () => undefined),
    clients: { claim: vi.fn(async () => undefined), matchAll: vi.fn(async () => [{ url: `${ORIGIN}/home`, navigate: vi.fn(async () => undefined) }]) },
    registration: { unregister: vi.fn(async () => true) },
    addEventListener: (type: string, fn: (e: unknown) => void) => {
      handlers[type] = fn
    },
  }
  async function fire(type: string, extra: Record<string, unknown> = {}) {
    let waited: Promise<unknown> = Promise.resolve()
    let responded: Promise<Response> | Response | undefined
    handlers[type]?.({ ...extra, waitUntil: (p: Promise<unknown>) => (waited = p), respondWith: (r: Promise<Response> | Response) => (responded = r) })
    await waited
    return responded === undefined ? undefined : await responded
  }
  return { scope: scope as unknown as WorkerScope, caches, fire, raw: scope }
}

const ok = (body = 'ok') => new Response(body, { status: 200 })
function navigation(path: string): Request {
  // Request.mode cannot be set to "navigate" from a constructor; the worker only reads it.
  const r = new Request(`${ORIGIN}${path}`)
  Object.defineProperty(r, 'mode', { value: 'navigate' })
  return r
}

describe('startWorker (S1-17)', () => {
  it('install precaches index.html, its entry chunks and the shell files, not lazy chunks', async () => {
    const { scope, caches, fire } = fakeScope(async (req) => (new URL(req.url).pathname === '/index.html' ? ok(INDEX) : ok()))
    startWorker(scope, { build: 'b2' })
    await fire('install')
    const keys = [...caches.get('edforge-shell-b2')!.store.keys()]
    expect(keys).toEqual(expect.arrayContaining(['/index.html', '/offline.html', '/manifest.json', '/icon-192.png', '/static/js/index.a1.js', '/static/css/index.c1.css']))
    expect(keys.some((k) => k.includes('/async/'))).toBe(false)
    // The browser fetches the install-size icons itself; a first visit on a metered link should not.
    expect(keys).not.toContain('/icon-512.png')
    expect(keys).not.toContain('/icon-maskable-512.png')
  })

  it('activate deletes the other builds\' caches and keeps this one', async () => {
    const { scope, caches, fire, raw } = fakeScope(async () => ok())
    for (const n of ['edforge-shell-b1', 'edforge-static-b1', 'edforge-shell-b2', 'edforge-static-b2']) await scope.caches.open(n)
    startWorker(scope, { build: 'b2' })
    await fire('activate')
    expect([...caches.keys()].sort()).toEqual(['edforge-shell-b2', 'edforge-static-b2'])
    expect(raw.clients.claim).toHaveBeenCalled()
  })

  it('serves a page from the network, then the cached shell, then offline.html', async () => {
    let online = true
    const { scope, fire } = fakeScope(async (req) => {
      if (!online) throw new TypeError('Failed to fetch')
      return new URL(req.url).pathname === '/index.html' ? ok(INDEX) : ok(`net ${new URL(req.url).pathname}`)
    })
    startWorker(scope, { build: 'b2' })
    await fire('install')
    expect(await (await fire('fetch', { request: navigation('/academics/students') }))!.text()).toBe('net /academics/students')
    online = false
    expect(await (await fire('fetch', { request: navigation('/academics/students') }))!.text()).toBe(INDEX)
    const shell = await scope.caches.open('edforge-shell-b2')
    ;(shell as unknown as FakeCache).store.delete('/index.html')
    expect(await (await fire('fetch', { request: navigation('/home') }))!.text()).toBe('body of /offline.html')
  })

  it('serves the entry chunks it precached, offline, before they were ever used', async () => {
    let online = true
    const { scope, fire } = fakeScope(async (req) => {
      if (!online) throw new TypeError('Failed to fetch')
      return new URL(req.url).pathname === '/index.html' ? ok(INDEX) : ok('net')
    })
    startWorker(scope, { build: 'b2' })
    await fire('install')
    online = false
    for (const path of ['/static/js/index.a1.js', '/static/css/index.c1.css']) {
      expect(await (await fire('fetch', { request: new Request(`${ORIGIN}${path}`) }))!.text()).toBe(`body of ${path}`)
    }
  })

  it('caches a hashed file on first use and serves it from the cache after', async () => {
    const { scope, caches, fire, raw } = fakeScope(async () => ok('chunk'))
    startWorker(scope, { build: 'b2' })
    const req = () => new Request(`${ORIGIN}/static/js/async/finance.f1.js`)
    expect(await (await fire('fetch', { request: req() }))!.text()).toBe('chunk')
    expect(await (await fire('fetch', { request: req() }))!.text()).toBe('chunk')
    expect(raw.fetch).toHaveBeenCalledTimes(1)
    expect([...caches.get('edforge-static-b2')!.store.keys()]).toEqual(['/static/js/async/finance.f1.js'])
  })

  it('leaves API, avatar, AWS, Cognito, authorised and write requests to the browser', async () => {
    const { scope, fire, raw } = fakeScope(async () => ok())
    startWorker(scope, { build: 'b2' })
    const untouched = [
      new Request(`${ORIGIN}/api/academics/students`),
      new Request(`${ORIGIN}/avatar/v1/initials/sg.svg`),
      new Request('https://bucket.s3.amazonaws.com/x.png'),
      new Request('https://edforge.auth.ap-south-1.amazoncognito.com/oauth2/token'),
      new Request(`${ORIGIN}/static/js/a.js`, { headers: { Authorization: 'Bearer x' } }),
      new Request(`${ORIGIN}/static/js/a.js`, { method: 'POST', body: '{}' }),
    ]
    for (const request of untouched) expect(await fire('fetch', { request })).toBeUndefined()
    expect(raw.fetch).not.toHaveBeenCalled()
  })

  it('moves to the waiting version only when the page asks (SKIP_WAITING)', async () => {
    const { scope, fire, raw } = fakeScope(async () => ok())
    startWorker(scope, { build: 'b2' })
    await fire('install')
    expect(raw.skipWaiting).not.toHaveBeenCalled()
    await fire('message', { data: { type: 'SKIP_WAITING' } })
    expect(raw.skipWaiting).toHaveBeenCalledTimes(1)
  })

  it('PURGE (sign-out, S1-19): keeps only this build\'s precache', async () => {
    const { scope, caches, fire } = fakeScope(async () => ok())
    for (const n of ['edforge-shell-b1', 'edforge-static-b1', 'edforge-static-b2', 'other']) await scope.caches.open(n)
    startWorker(scope, { build: 'b2' })
    await fire('install')
    await fire('message', { data: { type: 'PURGE' } })
    expect([...caches.keys()]).toEqual(['edforge-shell-b2'])
  })

  it('SW_KILL: deletes every cache, unregisters and reloads the open tabs', async () => {
    const { scope, caches, fire, raw } = fakeScope(async () => ok())
    for (const n of ['edforge-shell-b1', 'edforge-static-b1', 'other']) await scope.caches.open(n)
    startWorker(scope, { build: 'b2', kill: true })
    await fire('install')
    expect(raw.skipWaiting).toHaveBeenCalled()
    await fire('activate')
    expect([...caches.keys()]).toEqual([])
    expect(raw.registration.unregister).toHaveBeenCalled()
    const [tab] = await raw.clients.matchAll.mock.results[0]!.value
    expect(tab.navigate).toHaveBeenCalledWith(`${ORIGIN}/home`)
    expect(await fire('fetch', { request: navigation('/home') })).toBeUndefined()
  })
})
