// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { reached } from './reach.mjs'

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

  it('the placePage wrapper and the v2 page registry reach the routes it draws, for every role', () => {
    const placed = { screens: { 'shell-today-today': { status: 'mapped', route: '/home' }, 'shell-calendar-month': { status: 'mapped', route: '/calendar' } } }
    for (const f of ['apps/shell/src/components/layout/PlacePage.tsx', 'apps/shell/src/config/nav-v2-pages.ts']) {
      expect((reached([f], placed) as Hit[]).map((r) => r.id).sort()).toEqual(['shell-calendar-month', 'shell-today-today'])
    }
  })

  it('a golden capture is reached through its golden page, and other /dev routes are still not captures', () => {
    const golden = {
      screens: {
        'shell-table-students@golden-table': { status: 'mapped', route: '/dev/golden/table' },
        'shell-today-today@golden-time': { status: 'mapped', route: '/dev/golden/time' },
        'kit-table-default': { status: 'mapped', route: '/dev/table' },
      },
    }
    expect((reached(['apps/shell/src/pages/_golden/table/index.tsx'], golden) as Hit[]).map((r) => r.id)).toEqual(['shell-table-students@golden-table'])
    expect((reached(['apps/shell/src/pages/_golden/GoldenPage.tsx'], golden) as Hit[]).map((r) => r.id).sort()).toEqual(['shell-table-students@golden-table', 'shell-today-today@golden-time'])
    expect((reached(['package.json'], golden) as Hit[]).map((r) => r.id).sort()).toEqual(['shell-table-students@golden-table', 'shell-today-today@golden-time'])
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

  it('a sheet built on another view\'s route (map.json search) counts as that sheet only; the view stays not built and doesn\'t hold it', () => {
    const shared = {
      screens: {
        'academics-timetable-cover': { status: 'mapped', kind: 'sheet', route: '/academics/timetable', search: 'view=cover&section=$coverSectionId&period=$coverPeriodId' },
        'academics-timetable-whole-school': { status: 'not built yet', kind: 'view', route: '/academics/timetable' },
      },
    }
    const hits = reached(['apps/shell/src/pages/v2/timetable/cover/CoverTask.tsx'], shared) as Hit[]
    expect(hits.map((h) => h.id)).toEqual(['academics-timetable-cover'])
    expect(hits.some((h) => h.unbuilt)).toBe(false)
  })
})
