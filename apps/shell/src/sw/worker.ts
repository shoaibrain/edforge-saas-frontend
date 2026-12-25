/**
 * The service worker's event wiring (S1-17), kept apart from the entry
 * (sw.ts) so it runs against a fake scope in tests. The rules live in
 * strategy.ts. Typed with the few worker APIs it uses, so the shell's DOM
 * typecheck covers it without the webworker lib.
 */
import { OPEN_NOTICE, lockScreenOf } from './push'
import {
  OFFLINE_URL,
  SHELL_URL,
  cachesToDelete,
  cachesToPurgeOnSignOut,
  decide,
  isCacheable,
  precacheName,
  precacheUrls,
  runtimeName,
} from './strategy'

interface ExtendableEventLike {
  waitUntil(p: Promise<unknown>): void
}
interface FetchEventLike extends ExtendableEventLike {
  request: Request
  respondWith(r: Response | Promise<Response>): void
}
interface MessageEventLike extends ExtendableEventLike {
  data: unknown
}
interface ClientLike {
  url: string
  navigate?(url: string): Promise<unknown>
  focus?(): Promise<unknown>
  postMessage?(message: unknown): void
}
interface PushEventLike extends ExtendableEventLike {
  data: { text(): string } | null
}
interface NotificationEventLike extends ExtendableEventLike {
  notification: { close(): void; data?: { url?: string } | null }
}

export interface WorkerScope {
  location: { origin: string }
  caches: CacheStorage
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>
  skipWaiting(): Promise<void>
  clients: { claim(): Promise<void>; matchAll(opts?: { type?: string; includeUncontrolled?: boolean }): Promise<readonly ClientLike[]>; openWindow?(url: string): Promise<unknown> }
  registration: { unregister(): Promise<boolean>; showNotification?(title: string, options?: object): Promise<void> }
  addEventListener(type: 'install' | 'activate', fn: (e: ExtendableEventLike) => void): void
  addEventListener(type: 'fetch', fn: (e: FetchEventLike) => void): void
  addEventListener(type: 'message', fn: (e: MessageEventLike) => void): void
  addEventListener(type: 'push', fn: (e: PushEventLike) => void): void
  addEventListener(type: 'notificationclick', fn: (e: NotificationEventLike) => void): void
}

export interface WorkerOptions {
  build: string
  /** SW_KILL=1 at build: a worker that deletes every cache and unregisters itself. */
  kill?: boolean
}

export function startWorker(scope: WorkerScope, { build, kill = false }: WorkerOptions): void {
  if (kill) {
    startKillSwitch(scope)
    return
  }
  const precache = precacheName(build)
  const runtime = runtimeName(build)

  scope.addEventListener('install', (event) => {
    event.waitUntil(
      (async () => {
        const cache = await scope.caches.open(precache)
        const shell = await scope.fetch(SHELL_URL, { cache: 'no-store' })
        if (!shell.ok) throw new Error(`index.html ${shell.status}`)
        const html = await shell.clone().text()
        await cache.put(SHELL_URL, shell)
        await cache.addAll(precacheUrls(html).filter((u) => u !== SHELL_URL))
      })(),
    )
  })

  scope.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        const keys = await scope.caches.keys()
        await Promise.all(cachesToDelete(keys, build).map((k) => scope.caches.delete(k)))
        await scope.clients.claim()
      })(),
    )
  })

  scope.addEventListener('message', (event) => {
    const type = (event.data as { type?: string } | null)?.type
    if (type === 'SKIP_WAITING') event.waitUntil(scope.skipWaiting())
    // Sign-out (S1-19): keep only this build's precache.
    if (type === 'PURGE') {
      event.waitUntil(
        (async () => {
          const keys = await scope.caches.keys()
          await Promise.all(cachesToPurgeOnSignOut(keys, build).map((k) => scope.caches.delete(k)))
        })(),
      )
    }
  })

  // Web push: the lock screen gets the title only.
  scope.addEventListener('push', (event) => {
    const { title, options } = lockScreenOf(event.data?.text())
    event.waitUntil(scope.registration.showNotification?.(title, options) ?? Promise.resolve())
  })

  // A tap asks an open window to go there itself: loading the address would drop unsaved work.
  scope.addEventListener('notificationclick', (event) => {
    event.notification.close()
    const url = event.notification.data?.url || '/messages'
    event.waitUntil(
      (async () => {
        const windows = await scope.clients.matchAll({ type: 'window', includeUncontrolled: true })
        const open = windows.find((c) => new URL(c.url).origin === scope.location.origin)
        if (open?.postMessage && open.focus) {
          await open.focus()
          open.postMessage({ type: OPEN_NOTICE, url })
        } else await scope.clients.openWindow?.(new URL(url, scope.location.origin).href)
      })(),
    )
  })

  scope.addEventListener('fetch', (event) => {
    const req = event.request
    const decision = decide({ url: req.url, method: req.method, mode: req.mode, authorized: req.headers.has('Authorization') }, scope.location.origin)
    if (decision === 'network') return
    if (decision === 'navigate') event.respondWith(navigate(scope, req, precache))
    else if (decision === 'static') event.respondWith(cacheFirst(scope, req, runtime, precache))
    else event.respondWith(fromPrecache(scope, req, precache))
  })
}

async function navigate(scope: WorkerScope, req: Request, precache: string): Promise<Response> {
  try {
    return await scope.fetch(req)
  } catch {
    const cache = await scope.caches.open(precache)
    return (await cache.match(SHELL_URL)) ?? (await cache.match(OFFLINE_URL)) ?? Response.error()
  }
}

async function cacheFirst(scope: WorkerScope, req: Request, runtime: string, precache: string): Promise<Response> {
  const cache = await scope.caches.open(runtime)
  // The entry chunks are hashed files too, but install keeps them in the precache.
  const hit = (await cache.match(req)) ?? (await (await scope.caches.open(precache)).match(req))
  if (hit) return hit
  const res = await scope.fetch(req)
  if (isCacheable(res)) await cache.put(req, res.clone())
  return res
}

async function fromPrecache(scope: WorkerScope, req: Request, precache: string): Promise<Response> {
  const cache = await scope.caches.open(precache)
  return (await cache.match(req, { ignoreSearch: true })) ?? scope.fetch(req)
}

function startKillSwitch(scope: WorkerScope): void {
  scope.addEventListener('install', (event) => event.waitUntil(scope.skipWaiting()))
  scope.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        const keys = await scope.caches.keys()
        await Promise.all(keys.map((k) => scope.caches.delete(k)))
        await scope.registration.unregister()
        // Load every open tab again, now without a worker.
        const clients = await scope.clients.matchAll({ type: 'window' })
        await Promise.all(clients.map((c) => c.navigate?.(c.url)))
      })(),
    )
  })
}
