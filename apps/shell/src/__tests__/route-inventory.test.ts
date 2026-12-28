/**
 * Route inventory (S0-03, #802; closes #523).
 *
 * There is no composed router tree: the shell mounts `/academics/$`,
 * `/finance/$` and `/people/$` splats and each module builds its own tree
 * with createRemoteRouter. This test imports the shell tree and each module
 * tree, prefixes module paths with their mount, and snapshots the sorted
 * full paths. A route whose beforeLoad throws a redirect is marked
 * `→ <target>`, so adding, removing or redirecting a URL shows up in review.
 * It is taken in production mode, so development-only routes stay out.
 */

import { describe, expect, it, vi } from 'vitest'
import { isRedirect, type AnyRoute } from '@tanstack/react-router'
import { BACK_PAGES } from '@edforge/config/back'

// The inventory is the production app's (S2-09): development-only routes
// such as /dev/design-system are not registered there.
vi.hoisted(() => {
  vi.stubEnv('DEV', false)
  vi.stubEnv('PROD', true)
})
import { router as shellRouter } from '../router'
import { router as academicsRouter } from '../../../academics/src/router'
import { router as financeRouter } from '../../../finance/src/router'
import { router as peopleRouter } from '../../../people/src/router'

vi.setConfig({ testTimeout: 60_000 })

const MOUNTS = [
  ['/academics', academicsRouter],
  ['/finance', financeRouter],
  ['/people', peopleRouter],
] as const

/** The redirect target a route's beforeLoad throws for a sample location, or null. */
async function redirectTarget(route: AnyRoute, fullPath: string): Promise<string | null> {
  const beforeLoad = route.options?.beforeLoad as ((ctx: unknown) => unknown) | undefined
  if (!beforeLoad) return null
  const params = new Proxy({}, { get: (_t, key) => (typeof key === 'string' ? `:${key}` : undefined) })
  try {
    await beforeLoad({
      params,
      search: {},
      location: { pathname: fullPath, search: {}, searchStr: '', href: fullPath, hash: '', state: {} },
      context: {},
      cause: 'enter',
      preload: false,
      navigate: () => undefined,
      buildLocation: () => ({}),
    })
  } catch (thrown) {
    if (isRedirect(thrown)) {
      const opts = (thrown as { options?: { to?: string; href?: string; search?: unknown; params?: Record<string, string> } }).options ?? {}
      const params = opts.params ?? {}
      const to = (opts.href ?? opts.to ?? '?')
        .replace(/\/\$$/, params._splat ? `/${params._splat}` : '/$')
        .replace(/\$([A-Za-z]\w*)/g, (m, key: string) => (typeof params[key] === 'string' && !params[key].startsWith(':') ? params[key] : m))
      // The sign-in guard is a session check, not a redirect of the URL.
      if (to === '/login') return null
      const search = opts.search && typeof opts.search === 'object' && Object.keys(opts.search).length
        ? `?${new URLSearchParams(Object.entries(opts.search as Record<string, unknown>).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString()}`
        : ''
      return `${to}${search === '?' ? '' : search}`
    }
    // A guard that needs a real session (auth, permissions) is not a redirect of the URL.
    return null
  }
  return null
}

async function inventory(routes: Record<string, AnyRoute>, mount = ''): Promise<string[]> {
  const lines = new Map<string, string>()
  for (const route of Object.values(routes)) {
    if (route.isRoot) continue
    const own = route.fullPath === '/' ? '' : route.fullPath.replace(/\/$/, '')
    const full = `${mount}${own}` || '/'
    // Pathless layouts share their parent's path; the first entry for a path wins unless it redirects.
    const target = await redirectTarget(route, full)
    const mountTarget = target && mount && target.startsWith('/') && !target.startsWith(mount) ? `${mount}${target === '/' ? '' : target}` : target
    const line = mountTarget ? `${full}  → ${mountTarget}` : full
    if (!lines.has(full) || mountTarget) lines.set(full, line)
  }
  return [...lines.values()]
}

let cached: Promise<string[]> | null = null
function fullInventory(): Promise<string[]> {
  cached ??= (async () =>
    [
      ...(await inventory(shellRouter.routesById as Record<string, AnyRoute>)),
      ...(await Promise.all(MOUNTS.map(([mount, r]) => inventory(r.routesById as Record<string, AnyRoute>, mount)))).flat(),
    ].sort((a, b) => a.localeCompare(b)))()
  return cached
}

describe('route inventory', () => {
  it('snapshots every full path the app serves, marking redirects', async () => {
    const all = await fullInventory()
    expect(all.length).toBeGreaterThan(100)
    expect(all.join('\n')).toMatchSnapshot()
  })

  it('every page a Back may open is a real page, not a redirect or a typo', async () => {
    const pages = new Set(await fullInventory())
    expect(BACK_PAGES.filter((page) => !pages.has(page))).toEqual([])
  })

  it('the old school year planner and the remote calendar are gone; their URLs only redirect (S5-10)', async () => {
    const all = await fullInventory()
    expect(all).toContain('/settings/school/year  → /academics/setup/year')
    expect(all).not.toContain('/settings/school/year')
    // The academics remote no longer registers /calendar; the shell's legacy entry sends it to /calendar.
    expect(all.filter((line) => line.startsWith('/academics/calendar'))).toEqual(['/academics/calendar  → /calendar'])
    for (const page of ['/academics/setup/year', '/academics/setup/day', '/calendar']) expect(all).toContain(page)
  })
})
