/**
 * Registers /sw.js in production builds (S1-18) and offers a new version when
 * one is waiting: a non-blocking "New version available" toast with Reload.
 * Reload asks the waiting worker to take over (SKIP_WAITING) and reloads once
 * it controls the page. Nothing reloads on its own, so no form is lost; the
 * stale-chunk reload (lib/chunk-error-handler) hands over to a waiting worker
 * first.
 */
import { toast } from 'sonner'
import { i18n } from '@edforge/i18n'
import { buildId } from '../lib/build-id'
import { OPEN_NOTICE } from './push'
import { cachesToPurgeOnSignOut } from './strategy'

export const UPDATE_TOAST_ID = 'edforge-sw-update'
/** How often a reopened app looks for a release: hourly at most, for one small file. */
export const UPDATE_CHECK_MS = 60 * 60 * 1000

type Registration = Pick<ServiceWorkerRegistration, 'waiting' | 'installing' | 'addEventListener' | 'update'>
interface Container {
  controller: ServiceWorker | null
  register(url: string, opts?: RegistrationOptions): Promise<Registration>
  addEventListener(type: 'controllerchange', fn: () => void, opts?: AddEventListenerOptions): void
  addEventListener(type: 'message', fn: (e: { data: unknown }) => void): void
  startMessages?(): void
}

let current: Registration | null = null

function container(): Container | null {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null
  return navigator.serviceWorker as unknown as Container
}

/** Ask the waiting worker to take over, and reload once it controls the page. */
export function applyUpdate(reload: () => void = () => window.location.reload()): boolean {
  const sw = container()
  const waiting = current?.waiting
  if (!sw || !waiting) return false
  sw.addEventListener('controllerchange', reload, { once: true })
  waiting.postMessage({ type: 'SKIP_WAITING' })
  return true
}

/** For a reload that is happening anyway (a stale chunk): let the waiting worker take over first. */
export function activateWaitingWorker(): boolean {
  const waiting = current?.waiting
  if (!waiting) return false
  waiting.postMessage({ type: 'SKIP_WAITING' })
  return true
}

export function showUpdateToast(): void {
  toast(String(i18n.t('common:update.available')), {
    id: UPDATE_TOAST_ID,
    duration: Infinity,
    action: { label: String(i18n.t('common:update.reload')), onClick: () => applyUpdate() },
  })
}

/**
 * Register the worker and call `onUpdate` whenever a new version is waiting:
 * one found waiting at start, or one that finishes installing while an older
 * worker controls the page. The first install (no controller yet) is not an
 * update.
 */
/** The in-app path a tapped notification asks an open window for, or nothing. */
function noticePath(data: unknown): string | null {
  const { type, url } = (data ?? {}) as { type?: unknown; url?: unknown }
  return type === OPEN_NOTICE && typeof url === 'string' && /^\/messages(\?|$)/.test(url) ? url : null
}

export async function registerServiceWorker({
  enabled = import.meta.env.PROD,
  onUpdate = showUpdateToast,
  onOpenNotice,
}: {
  enabled?: boolean
  onUpdate?: () => void
  /** Must go through the app router, whose unsaved-work guard has to be asked. */
  onOpenNotice?: (path: string) => void
} = {}): Promise<Registration | null> {
  const sw = container()
  if (!enabled || !sw) return null
  sw.addEventListener('message', (e) => {
    const path = noticePath(e.data)
    if (path) onOpenNotice?.(path)
  })
  sw.startMessages?.()
  try {
    const reg = await sw.register('/sw.js', { scope: '/' })
    current = reg
    if (reg.waiting && sw.controller) onUpdate()
    reg.addEventListener('updatefound', () => {
      const next = reg.installing
      next?.addEventListener('statechange', () => {
        if (next.state === 'installed' && sw.controller) onUpdate()
      })
    })
    // An installed app is reopened for days without loading a page, so the browser never looks by itself.
    let checked = Date.now()
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now() - checked < UPDATE_CHECK_MS) return
      checked = Date.now()
      void reg.update().catch(() => undefined)
    })
    return reg
  } catch (err) {
    console.warn('[EdForge] service worker not registered', err instanceof Error ? err.name : typeof err)
    return null
  }
}

/**
 * Sign-out (S1-19): delete every CacheStorage entry but this build's precache,
 * here and in the worker (PURGE), so the next person on the device starts
 * from the app shell alone. Never throws; gives up after `timeoutMs`.
 */
export async function purgeRuntimeCaches(build: string = buildId(), timeoutMs = 3000): Promise<string[]> {
  if (typeof caches === 'undefined') return []
  try {
    container()?.controller?.postMessage({ type: 'PURGE' })
  } catch {
    // no worker to tell
  }
  const work = (async () => {
    const doomed = cachesToPurgeOnSignOut(await caches.keys(), build)
    await Promise.all(doomed.map((k) => caches.delete(k)))
    return doomed
  })()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<string[]>((resolve) => {
    timer = setTimeout(() => resolve([]), timeoutMs)
  })
  try {
    return await Promise.race([work, timeout])
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}
