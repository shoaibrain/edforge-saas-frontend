/**
 * Link audit (S2-04, W1-B1). Every in-app link literal across apps/ — `to:`,
 * `to="…"`, `href:`, `href="…"`, `navigate({ to })` — must land on a page the
 * app serves, and never on an old URL from the legacy table (those only
 * redirect). A module's links may be relative to its mount (`/invoices` in
 * finance is `/finance/invoices`). A splat link (`to="/finance/$"`) is read
 * with its `_splat` literal. An `href` that goes through `appLinkClick('…')`
 * with the same path is a full app path, never module-relative (it crosses
 * roots through the shell). Template literals and external links are not
 * checked.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { AnyRoute } from '@tanstack/react-router'
import { legacyTarget } from '../router/legacy-redirects'
import { router as shellRouter } from '../router'
import { router as academicsRouter } from '../../../academics/src/router'
import { router as financeRouter } from '../../../finance/src/router'
import { router as peopleRouter } from '../../../people/src/router'

vi.setConfig({ testTimeout: 60_000 })

const APPS = join(__dirname, '../../..')
const MOUNTS: Record<string, string> = { academics: '/academics', finance: '/finance', people: '/people' }

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === '__tests__' || name === 'test' || name.startsWith('.')) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) sourceFiles(full, out)
    else if (/\.(ts|tsx)$/.test(name) && !/\.(test|spec|stories)\.tsx?$/.test(name) && !name.endsWith('.d.ts')) out.push(full)
  }
  return out
}

/** Every full path the app serves, as patterns (a `$param` matches one segment; a splat matches the rest). */
function servedPatterns(): RegExp[] {
  const paths = new Set<string>()
  const add = (routes: Record<string, AnyRoute>, mount = '') => {
    for (const r of Object.values(routes)) {
      if (r.isRoot) continue
      const own = r.fullPath === '/' ? '' : r.fullPath.replace(/\/$/, '')
      paths.add(`${mount}${own}` || '/')
    }
  }
  add(shellRouter.routesById as Record<string, AnyRoute>)
  add(academicsRouter.routesById as Record<string, AnyRoute>, '/academics')
  add(financeRouter.routesById as Record<string, AnyRoute>, '/finance')
  add(peopleRouter.routesById as Record<string, AnyRoute>, '/people')
  // A module splat is a mount, not a page: its pages come from the module tree above.
  return [...paths]
    .filter((p) => !Object.values(MOUNTS).some((m) => p === `${m}/$`))
    .map((p) => new RegExp(`^${p.replace(/\/\$$/, '(/.*)?').replace(/\$[A-Za-z_]\w*/g, '[^/]+')}$`))
}

const LINK = /(?:\bto|\bhref)\s*[:=]\s*\{?\s*(['"])(\/[^'"\s]*)\1/g
const TEMPLATE_LINK = /(?:\bto|\bhref)\s*[:=]\s*\{?\s*`(\/[^`]*)`/g
const DEAD_LINK = /(?:\bto|\bhref)\s*[:=]\s*\{?\s*(['"`])#\1/g
/** Development pages and golden samples draw links that are not meant to open. */
const SAMPLE_PAGES = /[\\/]pages[\\/](dev|_golden)[\\/]/

/** A template link's path with each whole `${…}` segment as one param, or null when the path can't be read. */
function templatePath(raw: string): string | null {
  const path = raw.split(/[?#]/)[0]!.replace(/\/\$\{[^}]*\}(?=\/|$)/g, '/x')
  return path.includes('${') ? null : path
}
const SKIP = /^\/(api|static|icons?|images?|fonts|avatar)\b|\.[a-z0-9]{2,4}$|^\/\//i

interface Link {
  file: string
  line: number
  path: string
  /** Written as `href="…" onClick={appLinkClick('…')}` (or `navigateApp('…')`): an app path, not module-relative. */
  absolute?: boolean
}

function links(): Link[] {
  const out: Link[] = []
  for (const file of sourceFiles(APPS)) {
    const text = readFileSync(file, 'utf8')
    const lineOf = (index: number) => text.slice(0, index).split('\n').length
    for (const m of text.matchAll(TEMPLATE_LINK)) {
      const path = templatePath(m[1]!)?.replace(/(.)\/$/, '$1')
      if (path && !SKIP.test(path)) out.push({ file: relative(APPS, file), line: lineOf(m.index), path })
    }
    for (const m of text.matchAll(LINK)) {
      let raw = m[2]!
      if (raw.endsWith('/$')) {
        // `params: { _splat: 'payments' }` follows the splat target; without a literal the link is dynamic.
        const splat = /_splat\s*:\s*(['"])([^'"]*)\1/.exec(text.slice(m.index, m.index + 300))
        if (!splat) continue
        raw = `${raw.slice(0, -1)}${splat[2]}`
      }
      const path = raw.split(/[?#]/)[0]!.replace(/(.)\/$/, '$1')
      if (SKIP.test(path)) continue
      const near = text.slice(m.index, m.index + 200)
      const absolute = near.includes(`appLinkClick('${raw}')`) || near.includes(`navigateApp('${raw}')`)
      out.push({ file: relative(APPS, file), line: lineOf(m.index), path, absolute })
    }
  }
  return out
}

describe('link audit (S2-04)', () => {
  const served = servedPatterns()
  const all = links()
  const appOf = (file: string) => file.split(sep)[0]!
  /** The full paths a link can mean: as written, and under its module's mount. */
  const meanings = (l: Link) => {
    const mount = MOUNTS[appOf(l.file)]
    return mount && !l.absolute && !Object.values(MOUNTS).some((m) => l.path === m || l.path.startsWith(`${m}/`)) && l.path !== '/home'
      ? [`${mount}${l.path === '/' ? '' : l.path}`, l.path]
      : [l.path]
  }

  it('finds the links it audits', () => {
    expect(all.length).toBeGreaterThan(100)
  })

  it('no link targets an old URL that only redirects', () => {
    // A legacy `from` is a registered shell route too, but it only redirects.
    const stale = all.filter((l) => meanings(l).some((p) => legacyTarget(p) !== null))
    expect(stale.map((l) => `${l.file}:${l.line} ${l.path} → ${legacyTarget(meanings(l).find((p) => legacyTarget(p))!)!.to}`)).toEqual([])
  })

  it('every link lands on a page the app serves', () => {
    const lost = all.filter((l) => !meanings(l).some((p) => served.some((s) => s.test(p))))
    expect(lost.map((l) => `${l.file}:${l.line} ${l.path}`)).toEqual([])
  })

  it('no link goes to a bare #', () => {
    const dead = sourceFiles(APPS)
      .filter((file) => !SAMPLE_PAGES.test(file))
      .filter((file) => readFileSync(file, 'utf8').match(DEAD_LINK))
    expect(dead.map((file) => relative(APPS, file))).toEqual([])
  })
})

describe('old school year planner (S5-10, W1-F4)', () => {
  // Everything below was deleted with the old planner; nothing live may name it again.
  const GONE: readonly [string, RegExp][] = [
    ['the old planner page', /pages\/settings\/school\/year\b/],
    ['the old academic setup and bell schedule panels', /components\/settings\/(academic-setup|bell-schedule)\b/],
    ['RebuildCalendarCard, BlocksPanel, BlockDrawer', /\b(RebuildCalendarCard|RebuildCalendarLink|BlocksPanel|BlockDrawer)\b/],
    ['the old year URL gate', /academics-setup\/year\/legacy-redirect\b/],
    ['the "Open in the old planner" hatch', /\b(allowLegacyPlanner|isLegacyPlannerAllowed|openOldPlanner)\b/],
    ['the remote calendar route', /routes\/calendar\b|\bCalendarModule\b/],
    ['the calendarHomes flag', /\b(calendarHomes|useCalendarFlag|calendar-flags?)\b/],
  ]
  const PACKAGES = join(APPS, '../packages')
  const files = [
    ...sourceFiles(APPS),
    ...readdirSync(PACKAGES).flatMap((p) => {
      const src = join(PACKAGES, p, 'src')
      try {
        return statSync(src).isDirectory() ? sourceFiles(src) : []
      } catch {
        return []
      }
    }),
  ]
  const texts = files.map((file) => [relative(join(APPS, '..'), file), readFileSync(file, 'utf8')] as const)

  it.each(GONE)('no live file names %s', (_what, pattern) => {
    expect(texts.filter(([, text]) => pattern.test(text)).map(([file]) => file)).toEqual([])
  })

  it('no link or navigate goes to /settings/school/year; only the legacy table names it', () => {
    const named = texts.filter(([, text]) => text.includes('/settings/school/year')).map(([file]) => file)
    expect(named).toEqual([join('apps', 'shell', 'src', 'router', 'legacy-redirects.ts')])
  })
})
