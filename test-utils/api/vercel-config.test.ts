/**
 * S1-16: the service worker is served fresh and may control the whole site,
 * and the CSP lets the page start a same-origin worker and read its manifest.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

interface Route {
  src?: string
  handle?: string
  headers?: Record<string, string>
  continue?: boolean
}
const config = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'vercel.json'), 'utf8')) as { routes: Route[] }
const routes = config.routes

describe('vercel.json for the service worker (S1-16)', () => {
  const sw = routes.findIndex((r) => r.src === '^/sw\\.js$')
  const filesystem = routes.findIndex((r) => r.handle === 'filesystem')

  it('has a /sw.js route before the filesystem handler', () => {
    expect(sw).toBeGreaterThanOrEqual(0)
    expect(filesystem).toBeGreaterThan(sw)
    expect(new RegExp(routes[sw].src!).test('/sw.js')).toBe(true)
    expect(new RegExp(routes[sw].src!).test('/sw.json')).toBe(false)
  })

  it('serves /sw.js never cached, allowed to control /, and goes on to the file', () => {
    expect(routes[sw].headers).toEqual({ 'Cache-Control': 'no-cache, no-store, must-revalidate', 'Service-Worker-Allowed': '/' })
    expect(routes[sw].continue).toBe(true)
  })

  it('does not let the year-long static cache catch /sw.js', () => {
    const immutable = routes.filter((r) => r.headers?.['Cache-Control']?.includes('immutable'))
    for (const r of immutable) expect(new RegExp(r.src!).test('/sw.js')).toBe(false)
  })

  it('allows a same-origin worker and manifest in the CSP that /sw.js and the pages get', () => {
    const csp = routes.find((r) => r.headers?.['Content-Security-Policy'])!
    const policy = csp.headers!['Content-Security-Policy']
    expect(policy).toContain("worker-src 'self'")
    expect(policy).toContain("manifest-src 'self'")
    expect(new RegExp(csp.src!).test('/sw.js')).toBe(true)
  })
})
