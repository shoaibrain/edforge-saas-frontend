// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { reached, rebound } from './reach.mjs'

/** A map with two built captures and one not built yet, on real routes, so the test doesn't follow map.json's build progress. */
const map = {
  screens: {
    'people-staff-staff-directory': { status: 'mapped', route: '/people/staff' },
    'people-staff-staff-directory--empty': { status: 'mapped', route: '/people/staff', state: 'empty' },
    'shell-table-students': { status: 'mapped', route: '/academics/students' },
    'shell-today-today': { status: 'not built yet', route: '/home' },
  },
}
type Hit = { id: string; unbuilt?: boolean }
const built = (changed: string[]) => (reached(changed, map) as Hit[]).filter((r) => !r.unbuilt)
const screensReached = (changed: string[]) => [...new Set(built(changed).map((r) => r.id.split('--')[0]))]
const captures = 3

// The first call parses the whole app's import graph.
describe('screens a change reaches (G-7)', { timeout: 30_000 }, () => {
  it('a page change reaches that page only', () => {
    expect(screensReached(['apps/people/src/routes/staff.tsx'])).toEqual(['people-staff-staff-directory'])
  })

  it('a table kit change reaches every page that draws the kit, through the package barrel', () => {
    const hit = screensReached(['packages/ui/src/components/table/DataTable.tsx'])
    expect(hit).toContain('people-staff-staff-directory')
    expect(hit).toContain('shell-table-students')
  })

  it('a token change reaches every capture, through the shell stylesheet', () => {
    expect(built(['packages/theme/src/tokens.css'])).toHaveLength(captures)
  })

  it('a test-only or unrelated file reaches nothing', () => {
    expect(reached(['scripts/ci/gate.sh', 'docs/README.md', 'apps/people/src/routes/staff.test.tsx', 'apps/people/README.md'], map)).toEqual([])
  })

  it.each([
    'packages/theme/tokens/tokens.json',
    'packages/theme/postcss.config.js',
    'apps/shell/rsbuild.config.ts',
    'apps/shell/public/favicon.svg',
    'apps/people/package.json',
    'package.json',
    'pnpm-lock.yaml',
    'apps/shell/src/assets/fonts/inter.woff2',
  ])('a build input with no import edge (%s) reaches every capture', (file) => {
    expect(built([file])).toHaveLength(captures)
  })

  it('a change to the own page of a screen not built yet is reported as unbuilt', () => {
    expect(reached(['apps/shell/src/pages/HomePage.tsx'], map)).toEqual([expect.objectContaining({ id: 'shell-today-today', unbuilt: true })])
  })

  it('editing a component only that page imports, outside pages/, holds it too', () => {
    expect(reached(['apps/shell/src/components/today/TodayPage.tsx'], map)).toEqual([expect.objectContaining({ id: 'shell-today-today', unbuilt: true })])
  })

  it('a kit change does not hold a page that is not built yet', () => {
    expect((reached(['packages/ui/src/components/table/DataTable.tsx'], map) as Hit[]).some((r) => r.unbuilt)).toBe(false)
  })
  it('pointing a route at another page holds that page, though the router is no page file', () => {
    const router = 'apps/shell/src/router.tsx'
    const now = readFileSync(router, 'utf8')
    const swapped = now.replace(/component: HomePage,/, 'component: SchoolsPage,')
    expect(swapped).not.toBe(now)
    const moved = rebound((r: string) => (r === router ? swapped : readFileSync(r, 'utf8')))
    expect([...moved].map((m) => m.split('\u0000')[0])).toEqual(['/home'])
    const hits = reached([router], map, moved)
    expect(hits.find((h) => h.id === 'shell-today-today')).toMatchObject({ unbuilt: true })
    expect(rebound((r: string) => readFileSync(r, 'utf8')).size).toBe(0)
  })
})
