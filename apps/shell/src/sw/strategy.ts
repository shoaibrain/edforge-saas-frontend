/**
 * What the service worker keeps, and what it never touches (S1-17). Pure, so
 * every allow and deny case is unit-tested; bundled into /sw.js.
 *
 * - Precache only the app shell: index.html, its entry chunks, the icons,
 *   the manifest and offline.html. Lazy chunks are NOT precached: on Nepal
 *   4G that would download every module twice (#755).
 * - Other hashed static files (/static/**) are cached the first time they
 *   are used (cache first).
 * - Navigations go to the network first, then the cached shell, then
 *   offline.html.
 * - Never cached: /api/*, /avatar/*, anything on another origin (AWS,
 *   Cognito, fonts), a request with Authorization, any non-GET.
 * - Caches are named by build; activate deletes every other build's.
 */

/**
 * The app shell files outside the hashed bundle (public/). The 512 px icons
 * are left out: the browser fetches them itself when the app is installed,
 * and precaching them cost every first visit ~155 KB on a metered link.
 */
export const SHELL_FILES: readonly string[] = [
  '/index.html',
  '/offline.html',
  '/manifest.json',
  '/favicon.svg',
  '/icon-192.png',
  '/apple-touch-icon.png',
  '/boot-gate.js',
]

export const OFFLINE_URL = '/offline.html'
export const SHELL_URL = '/index.html'

const CACHE_PREFIX = 'edforge-'

/** This build's precache: the shell, kept until the next build activates. */
export function precacheName(build: string): string {
  return `${CACHE_PREFIX}shell-${build}`
}

/** This build's hashed files, cached on first use. */
export function runtimeName(build: string): string {
  return `${CACHE_PREFIX}static-${build}`
}

/** The entry chunks index.html loads: its same-origin scripts, stylesheets and preloads. */
export function entryAssetsFromHtml(html: string): string[] {
  const out = new Set<string>()
  const tag = /<(script|link)\b[^>]*>/gi
  for (const [el, name] of html.matchAll(tag)) {
    const lower = name.toLowerCase()
    if (lower === 'link' && !/\brel=["']?(stylesheet|modulepreload|preload)\b/i.test(el)) continue
    const attr = lower === 'script' ? /\bsrc=["']([^"']+)["']/i : /\bhref=["']([^"']+)["']/i
    const url = attr.exec(el)?.[1]
    // Same origin only: a root-relative path, never a scheme or protocol-relative URL.
    if (url && url.startsWith('/') && !url.startsWith('//')) out.add(url.split('#')[0])
  }
  return [...out]
}

/** Everything the install step caches, given this build's index.html. */
export function precacheUrls(html: string): string[] {
  return [...new Set([...SHELL_FILES, ...entryAssetsFromHtml(html)])]
}

export type Decision =
  /** Leave it to the browser: no respondWith, nothing cached. */
  | 'network'
  /** A page load: network first, then the cached shell, then offline.html. */
  | 'navigate'
  /** A hashed static file: cache first, cached on first use. */
  | 'static'
  /** A shell file from the precache. */
  | 'shell'

export interface RequestFacts {
  url: string
  method: string
  mode?: string
  /** Whether the request carries an Authorization header. */
  authorized?: boolean
}

const NEVER_HOSTS = [/(^|\.)amazonaws\.com$/i, /(^|\.)amazoncognito\.com$/i]
const NEVER_PATHS = [/^\/api(\/|$)/, /^\/avatar(\/|$)/]

export function decide(req: RequestFacts, origin: string): Decision {
  if (req.method.toUpperCase() !== 'GET') return 'network'
  if (req.authorized) return 'network'
  let url: URL
  try {
    url = new URL(req.url, origin)
  } catch {
    return 'network'
  }
  if (NEVER_HOSTS.some((h) => h.test(url.hostname))) return 'network'
  if (url.origin !== origin) return 'network'
  if (NEVER_PATHS.some((p) => p.test(url.pathname))) return 'network'
  if (req.mode === 'navigate') return 'navigate'
  if (url.pathname.startsWith('/static/')) return 'static'
  if (SHELL_FILES.includes(url.pathname)) return 'shell'
  return 'network'
}

/** Only a whole, same-origin, successful answer is kept. */
export function isCacheable(res: { ok: boolean; status: number; type: string }): boolean {
  return res.ok && res.status === 200 && (res.type === 'basic' || res.type === 'default')
}

/** On activate: every cache that is not this build's (our older builds, and anything else). */
export function cachesToDelete(keys: readonly string[], build: string): string[] {
  const keep = new Set([precacheName(build), runtimeName(build)])
  return keys.filter((k) => !keep.has(k))
}

/** On sign-out (S1-19): every cache but this build's precache, so nothing a person loaded stays behind. */
export function cachesToPurgeOnSignOut(keys: readonly string[], build: string): string[] {
  return keys.filter((k) => k !== precacheName(build))
}
