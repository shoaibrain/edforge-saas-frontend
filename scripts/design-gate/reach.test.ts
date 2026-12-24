// @vitest-environment node
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { offUnits, reached, roleProblems } from './reach.mjs'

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
})

describe('a place page built role by role (pages/v2/<place>/roles.ts)', { timeout: 30_000 }, () => {
  // On uat Today has no v2 page yet; the test draws one for the run if the branch has none.
  const dir = 'apps/shell/src/pages/v2/today'
  const page = `${dir}/index.tsx`
  const made = !existsSync(page)
  beforeAll(() => {
    if (made) {
      mkdirSync(dir, { recursive: true })
      writeFileSync(page, 'export default function Today() {\n  return null\n}\n')
    }
  })
  afterAll(() => {
    if (made) rmSync(page)
  })
  const today = {
    screens: {
      'shell-today-today': { status: 'mapped', route: '/home', persona: 'admin' },
      'shell-today-today--as-principal': { status: 'mapped', route: '/home', persona: 'principal' },
      'shell-today-today--as-teacher': { status: 'not built yet', route: '/home', persona: 'teacher' },
      'shell-today-approvals': { status: 'not built yet', route: '/home', persona: 'admin' },
    },
  }
  const leaders = () => ({ roles: ['admin', 'principal'], units: { 'shell-today-today': ['admin', 'principal'], 'shell-today-approvals': [] } })

  it("a unit that isn't on doesn't own the v2 folder: building the leaders' page holds no teacher capture", () => {
    const hits = reached([`${dir}/LeaderPage.tsx`, page], today, leaders) as Hit[]
    expect(hits.filter((h) => h.unbuilt)).toEqual([])
  })

  it("the old page is still the own page of a role the v2 page isn't shown to", () => {
    const hits = reached(['apps/shell/src/pages/HomePage.tsx'], today, leaders) as Hit[]
    expect(hits.filter((h) => h.unbuilt).map((h) => h.id)).toContain('shell-today-today--as-teacher')
  })

  it('every unit on for a role is mapped, and every mapped capture is on', () => {
    expect(roleProblems(today, leaders)).toEqual([])
    const half = () => ({ roles: ['admin', 'principal', 'teacher'], units: null })
    expect(roleProblems(today, half)).toEqual([
      expect.stringMatching(/^shell-today-today--as-teacher: shell-today-today is on for teacher/),
      expect.stringMatching(/^shell-today-approvals: shell-today-approvals is on for admin/),
    ])
    const none = () => ({ roles: [], units: null })
    expect(roleProblems(today, none)).toEqual([
      expect.stringMatching(/^shell-today-today: mapped, but shell-today-today is not on for admin/),
      expect.stringMatching(/^shell-today-today--as-principal: mapped, but/),
    ])
  })

  it('a unit switched off for a role the page is shown to is proven not drawn', () => {
    expect(offUnits(today, leaders)).toEqual(['shell-today-approvals'])
  })

  it('a unit roles.ts names must be a screen of map.json', () => {
    const typo = () => ({ roles: ['admin', 'principal'], units: { 'shell-today-today': ['admin', 'principal'], 'shell-today-aprovals': [] } })
    expect(roleProblems(today, typo)).toContain('pages/v2/today/roles.ts: unit shell-today-aprovals is no screen id in map.json')
  })
})
