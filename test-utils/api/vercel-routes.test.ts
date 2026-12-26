// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// With legacy `routes`, a top-level `headers` block is appended after the
// filesystem handler and the SPA catch-all, so it never applies. Response
// headers must be `continue` routes ahead of every route that ends routing.

interface Route {
  src?: string
  dest?: string
  handle?: string
  status?: number
  continue?: boolean
  headers?: Record<string, string>
}

const config = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8')) as {
  headers?: unknown
  routes: Route[]
}
const routes = config.routes

function directives(policy: string | undefined): Record<string, string[]> {
  return Object.fromEntries(
    (policy ?? '').split(';').map((d) => d.trim().split(/\s+/)).filter(([name]) => name).map(([name, ...values]) => [name, values]),
  )
}

/** Headers the leading `continue` routes give a path (later ones override), and the route that then takes it. */
function resolvePath(path: string): { headers: Record<string, string>; route: Route | undefined } {
  const headers: Record<string, string> = {}
  for (const route of routes) {
    if (!route.src) continue
    if (!new RegExp(route.src, 'i').test(path)) continue
    Object.assign(headers, route.headers ?? {})
    if (!route.continue) return { headers, route }
  }
  return { headers, route: undefined }
}

const IMMUTABLE = 'public, max-age=31536000, immutable'
const CSP = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
  'connect-src': ["'self'", 'https://*.amazonaws.com', 'https://*.amazoncognito.com'],
  'img-src': ["'self'", 'data:', 'blob:', 'https://*.amazonaws.com'],
  'object-src': ["'none'"],
  // The service worker and the manifest (S1-16).
  'worker-src': ["'self'"],
  'manifest-src': ["'self'"],
  'base-uri': ["'none'"],
  'frame-src': ["'self'", 'blob:'],
  'frame-ancestors': ["'self'"],
}
const PAGE_HEADERS = {
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Camera and location for EdForge's own pages only: no embedded page gets either, even if asked to.
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(self)',
}

describe('vercel.json routes', () => {
  it('has no top-level headers block', () => {
    expect(config.headers).toBeUndefined()
  })

  it('puts every header route first, as a continue route', () => {
    const firstFinal = routes.findIndex((r) => !r.continue)
    const headerRoutes = routes.map((r, i) => ({ r, i })).filter(({ r }) => r.headers)
    expect(headerRoutes.length).toBeGreaterThan(0)
    for (const { r, i } of headerRoutes) {
      expect(r.continue, r.src).toBe(true)
      expect(i, r.src).toBeLessThan(firstFinal)
    }
  })

  it('routes /avatar to the function before the /api proxy and the filesystem', () => {
    const avatar = routes.findIndex((r) => r.dest?.startsWith('/api/avatar'))
    const api = routes.findIndex((r) => r.src === '/api/(.*)')
    const fs = routes.findIndex((r) => r.handle === 'filesystem')
    expect(avatar).toBeGreaterThan(-1)
    expect(avatar).toBeLessThan(api)
    expect(api).toBeLessThan(fs)
    expect(resolvePath('/avatar/v1/lorelei/0123456789abcdef0123456789abcdef.svg').route?.dest).toBe('/api/avatar?path=$1')
  })

  it.each([
    '/static/js/index.ab12cd34.js',
    '/static/js/async/lib-react.ab12cd34.js',
    '/static/css/index.ab12cd34.css',
    '/static/font/inter.ab12cd34.woff2',
  ])('%s gets the immutable Cache-Control', (path) => {
    expect(resolvePath(path).headers['Cache-Control']).toBe(IMMUTABLE)
  })

  it('serves one SPA: no /remotes routes, the /api proxy, then the filesystem, then the index.html fallback', () => {
    expect(routes.some((r) => /remotes|remoteEntry|mf-manifest/.test(r.src ?? ''))).toBe(false)
    const api = routes.findIndex((r) => r.src === '/api/(.*)')
    const fs = routes.findIndex((r) => r.handle === 'filesystem')
    expect(routes[api].dest).toBe('${API_BASE_URL}/$1')
    expect(fs).toBeGreaterThan(api)
    expect(routes.at(-1)).toEqual({ src: '/(.*)', dest: '/index.html' })
    expect(resolvePath('/academics/students').route?.dest).toBe('/index.html')
  })

  it.each(['/', '/finance/payments', '/people/staff/abc', '/settings/account', '/index.html'])(
    'page %s gets the enforced CSP, the security headers and no cache override',
    (path) => {
      const { headers } = resolvePath(path)
      expect(directives(headers['Content-Security-Policy'])).toEqual(CSP)
      expect(headers['Content-Security-Policy-Report-Only']).toBeUndefined()
      expect(headers).toMatchObject(PAGE_HEADERS)
      expect(headers['Strict-Transport-Security']).toBeUndefined()
      expect(headers['Cache-Control']).toBeUndefined()
    },
  )

  it('serves a page template with nothing the enforced CSP would block', () => {
    const html = readFileSync(resolve(__dirname, '../../apps/shell/index.html'), 'utf8')
    for (const [, attrs] of html.matchAll(/<script\b([^>]*)>/gi)) {
      expect(/type="application\/ld\+json"/.test(attrs) || /src="\/(?!\/)/.test(attrs), attrs).toBe(true)
    }
    expect(html).not.toMatch(/\son[a-z]+\s*=/i)
    for (const [, href] of html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/gi)) {
      expect(href.startsWith('/') || href.startsWith('https://fonts.googleapis.com/'), href).toBe(true)
    }
  })

  it.each(['/avatar/v1/lorelei/0123456789abcdef0123456789abcdef.svg', '/api/users/me'])(
    '%s gets no page CSP or page headers (the function and the backend set their own)',
    (path) => {
      const { headers } = resolvePath(path)
      expect(headers['Content-Security-Policy']).toBeUndefined()
      expect(headers['Content-Security-Policy-Report-Only']).toBeUndefined()
      expect(headers['X-Frame-Options']).toBeUndefined()
    },
  )

  it('keeps api/ to plain ESM function sources (Vercel compiles everything there)', () => {
    const files = readdirSync(resolve(__dirname, '../../api'), { recursive: true }).map(String)
    expect(files.sort()).toEqual(['_avatar.mjs', 'avatar.mjs'])
  })
})
