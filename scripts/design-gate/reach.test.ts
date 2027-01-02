// @vitest-environment node
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { viewProblem } from '../design-parity/off-view.mjs'
import { offUnits, onUnits, placeContract, reached, roleProblems, runtimeRole, unfollowed, waitingCaptures, waitProblem, rebound } from './reach.mjs'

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

  it('tells a component added to an unbuilt page from a touch to the old one', () => {
    const page = 'apps/shell/src/components/today/TodayPage.tsx'
    type New = Hit & { built?: string }
    expect((reached([page], map, undefined, [page]) as New[])[0]).toMatchObject({ unbuilt: true, built: page })
    expect((reached([page], map) as New[])[0].built).toBeUndefined()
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

  // Two pages whose route files share a folder, and load one file of it between them.
  const neighbours = {
    screens: {
      account: { status: 'not built yet', route: '/settings/account' },
      security: { status: 'not built yet', route: '/settings/security' },
    },
  }
  const held = (file: string) => (reached([`apps/shell/src/pages/settings/${file}`], neighbours) as Hit[]).map((r) => r.id).sort()

  it('a neighbour’s own file, in the same folder, holds only the neighbour', () => {
    expect(held('security.tsx')).toEqual(['security'])
  })

  it('a file of the folder that both load holds both', () => {
    expect(held('phone/shared.tsx')).toEqual(['account', 'security'])
  })

  it.each([
    "import.meta.webpackContext!('./tabs')",
    "import.meta.webpackContext('./tabs', { recursive: true })",
    "import.meta.glob('./tabs/*.tsx')",
    "require.context('./tabs')",
    "require('./tabs/' + name)",
    "import('./tabs/' + name)",
    'import(`./tabs/${name}`)',
    'import(path)',
    "new URL('./worker.ts', import.meta.url)",
  ])('a folder that loads by %s counts whole', (load) => {
    expect(unfollowed('page.tsx', `export const x = (name: string, path: string) => ${load}`)).toBe(true)
  })

  it('literal imports are followed by the graph', () => {
    expect(unfollowed('page.tsx', "import a from './a'\nexport const b = () => import(/* webpackChunkName: \"x\" */ './b')\nexport const c = [a, import(`./c`)]")).toBe(false)
  })

  it('a file gone from the folder holds both: who loaded it is no longer known', () => {
    expect(held('gone.tsx')).toEqual(['account', 'security'])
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
    personas: { admin: 'TenantAdmin', principal: 'Principal', teacher: 'Teacher', vp: 'VicePrincipal', librarian: 'Staff' },
    screens: {
      'shell-today-today': { status: 'mapped', route: '/home', persona: 'admin' },
      'shell-today-today--as-principal': { status: 'mapped', route: '/home', persona: 'principal' },
      'shell-today-today--as-teacher': { status: 'not built yet', route: '/home', persona: 'teacher' },
      'shell-today-approvals': { status: 'not built yet', route: '/home', persona: 'admin' },
    },
  }
  // Only Today's contract is faked: the app's real v2 places have no captures in this fixture.
  const elsewhere = { roles: [] as string[], units: null, problems: [] as string[] }
  const leaders = (place?: string) => (place && place !== 'today' ? elsewhere : { roles: ['admin', 'principal'], units: { 'shell-today-today': ['admin', 'principal'], 'shell-today-approvals': [] }, problems: [] })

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
    const half = (place: string) => (place !== 'today' ? elsewhere : { roles: ['admin', 'principal', 'teacher'], units: null, problems: [] })
    expect(roleProblems(today, half)).toEqual([
      expect.stringMatching(/^shell-today-today--as-teacher: shell-today-today is on for teacher/),
      expect.stringMatching(/^shell-today-approvals: shell-today-approvals is on for admin/),
      'pages/v2/today/roles.ts: teacher is shown the v2 page, but no capture of it there is mapped, so nothing it sees is scored',
    ])
    const none = () => elsewhere
    expect(roleProblems(today, none)).toEqual([
      expect.stringMatching(/^shell-today-today: mapped, but shell-today-today is not on for admin/),
      expect.stringMatching(/^shell-today-today--as-principal: mapped, but/),
    ])
  })

  it('a refused page is mapped as the person it refuses, whom the page is not on for; any other state is not', () => {
    const as = (state: string) => roleProblems({ ...today, screens: { ...today.screens, [`shell-today-today--${state}`]: { status: 'mapped', route: '/home', persona: 'teacher', state } } }, leaders)
    expect(as('no-access')).toEqual([])
    expect(as('denied')).toEqual([])
    expect(as('big')).toEqual([expect.stringMatching(/^shell-today-today--big: mapped, but shell-today-today is not on for teacher/)])
  })

  it('a persona is held as the role the app shows it: vp is the vice principal', () => {
    const vp = { ...today, screens: { ...today.screens, 'shell-today-today--as-vp': { status: 'not built yet', route: '/home', persona: 'vp' } } }
    const withVp = () => ({ roles: ['admin', 'principal', 'vice-principal'], units: { 'shell-today-today': ['admin', 'principal', 'vice-principal'], 'shell-today-approvals': [] }, problems: [] })
    expect(roleProblems(vp, withVp)).toContain('shell-today-today--as-vp: shell-today-today is on for vp (the app shows vice-principal) in pages/v2/today/roles.ts, but this capture is "not built yet". Map every state and device of the unit, or switch it off')
  })

  it('a role shown the v2 page with no mapped capture there fails: nothing it sees would be scored', () => {
    const extra = () => ({ roles: ['admin', 'principal', 'accountant'], units: { 'shell-today-today': ['admin', 'principal'], 'shell-today-approvals': [] }, problems: [] })
    expect(roleProblems(today, extra)).toContain('pages/v2/today/roles.ts: accountant is shown the v2 page, but no capture of it there is mapped, so nothing it sees is scored')
  })

  it('a unit switched off for a role the page is shown to is proven not drawn', () => {
    expect(offUnits(today, leaders)).toEqual(['shell-today-approvals'])
    expect(onUnits(today, 'shell-today-approvals', leaders)).toEqual(['shell-today-today'])
  })

  it('a role switched on is judged in every page state, through "as" with its own status', () => {
    const states = (as?: Record<string, string>) => ({
      ...today,
      screens: { ...today.screens, 'shell-today-today--offline': { status: 'mapped', route: '/home', persona: 'admin', state: 'offline', ...(as ? { as } : {}) }, 'shell-today-today--big': { status: 'mapped', route: '/home', persona: 'admin', state: 'big' } },
    })
    expect(roleProblems(states(), leaders)).toEqual([expect.stringMatching(/^shell-today-today: on for principal in pages\/v2\/today\/roles\.ts, but not judged as them in offline\. Add "principal" to "as" on shell-today-today--offline$/)])
    expect(roleProblems(states({ principal: 'mapped' }), leaders)).toEqual([])
    expect(roleProblems(states({ principal: 'not built yet' }), leaders)).toEqual([expect.stringMatching(/^shell-today-today--offline@principal: shell-today-today is on for principal/)])
    const adminOnly = () => ({ roles: ['admin', 'principal'], units: { 'shell-today-today': ['admin'], 'shell-today-approvals': [] }, problems: [] })
    expect(roleProblems(states({ principal: 'mapped' }), adminOnly)).toContainEqual(expect.stringMatching(/^shell-today-today--offline@principal: mapped, but shell-today-today is not on for principal/))
    expect(offUnits(states({ principal: 'not built yet' }), adminOnly)).toContain('shell-today-today--offline@principal')
  })

  it('a unit roles.ts names must be a screen of map.json', () => {
    const typo = () => ({ roles: ['admin', 'principal'], units: { 'shell-today-today': ['admin', 'principal'], 'shell-today-aprovals': [] }, problems: [] })
    expect(roleProblems(today, typo)).toContain('pages/v2/today/roles.ts: unit shell-today-aprovals is no screen id in map.json')
  })
})

const rolesModules = import.meta.glob<{ roles: string[]; units?: Record<string, string[]> }>('../../apps/shell/src/pages/v2/*/roles.ts')

describe('the roles.ts contract is read exactly as the app imports it', { timeout: 30_000 }, () => {
  const dir = 'apps/shell/src/pages/v2/probe-contract'
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const write = (src: string) => {
    mkdirSync(dir, { recursive: true })
    writeFileSync(`${dir}/roles.ts`, src)
    return placeContract('probe-contract')
  }

  it('literal arrays and an object literal of units are read', () => {
    const c = write("import type { V2Role } from '../../../config/nav-v2'\nexport const roles: V2Role[] = ['admin', 'principal']\nexport const units = { 'shell-today-today': ['principal'], 'shell-today-approvals': [] } as const\n")
    expect(c).toEqual({ roles: ['admin', 'principal'], units: { 'shell-today-today': ['principal'], 'shell-today-approvals': [] }, problems: [] })
  })

  it('anything computed is refused, never read as empty', () => {
    const c = write("const LEADERS = ['admin', 'principal'] as const\nexport const roles = [...LEADERS]\n")
    expect(c.problems).toEqual([expect.stringMatching(/`roles` must be a literal array/)])
    const u = write("export const roles = ['admin']\nconst on = ['admin']\nexport const units = { 'shell-today-today': on }\n")
    expect(u.problems).toEqual([expect.stringMatching(/unit shell-today-today must be a literal array/)])
  })

  it('every roles.ts in the app parses to what it exports', async () => {
    const root = 'apps/shell/src/pages/v2'
    for (const place of readdirSync(root)) {
      if (place === 'probe-contract' || !existsSync(`${root}/${place}/roles.ts`)) continue
      const mod = await rolesModules[`../../${root}/${place}/roles.ts`]()
      const c = placeContract(place)
      expect(c.problems, place).toEqual([])
      expect(c.roles, place).toEqual([...mod.roles])
      if (mod.units) expect(c.units, place).toEqual(Object.fromEntries(Object.entries(mod.units).map(([k, v]) => [k, [...(v as string[])]])))
    }
  })
})

describe('a capture is held to the role the app shows its persona', () => {
  const personas = { admin: 'TenantAdmin', vp: 'VicePrincipal', 'vice-principal': 'VicePrincipal', librarian: 'Staff', visitor: 'SignedOut' }
  it('through the backend role and config/nav-v2 v2Role', () => {
    expect(runtimeRole('admin', personas)).toBe('admin')
    expect(runtimeRole('vp', personas)).toBe('vice-principal')
    expect(runtimeRole('vice-principal', personas)).toBe('vice-principal')
    expect(runtimeRole('librarian', personas)).toBe('staff')
    expect(runtimeRole('visitor', personas)).toBeNull()
  })

  it('reads the same role as the real v2Role for every persona in map.json', async () => {
    vi.doMock('../../apps/shell/src/config/nav-v2-pages', () => ({ hasV2Page: () => false, isPlaceWired: () => false }))
    const { v2Role } = await import('../../apps/shell/src/config/nav-v2')
    const map = JSON.parse(readFileSync(join(process.cwd(), 'scripts/design-parity/map.json'), 'utf8'))
    const backend = Object.values(map.personas as Record<string, string>)
    for (const role of [...new Set([...backend, 'Principal', 'VicePrincipal', 'Teacher', 'Staff', 'Accountant', 'Nurse', 'Counselor', 'Parent', 'Student', 'TenantAdmin', 'SignedOut'])]) {
      const user = role === 'TenantAdmin' ? { globalRole: 'TenantAdmin', assignments: {} } : { globalRole: 'User', assignments: { s1: role } }
      expect(runtimeRole('p', { p: role }), role).toBe(v2Role(user as never, 's1'))
    }
    for (const persona of Object.keys(map.personas)) {
      const role = map.personas[persona]
      const user = role === 'TenantAdmin' ? { globalRole: 'TenantAdmin', assignments: {} } : { globalRole: 'User', assignments: { s1: role } }
      expect(runtimeRole(persona, map.personas), persona).toBe(v2Role(user as never, 's1'))
    }
  })
})

describe('a sheet built on another view\'s route (map.json search)', { timeout: 30_000 }, () => {
  it('counts as that sheet only: the whole-school view, switched off in roles.ts, stays not built and is not held', () => {
    const shared = {
      personas: { admin: 'TenantAdmin' },
      screens: {
        'academics-timetable-cover': { status: 'mapped', kind: 'sheet', route: '/academics/timetable', persona: 'admin', search: 'view=cover&section=$coverSectionId&period=$coverPeriodId' },
        'academics-timetable-whole-school': { status: 'not built yet', kind: 'view', route: '/academics/timetable', persona: 'admin' },
      },
    }
    const roles = () => ({ roles: ['admin'], units: { 'academics-timetable-cover': ['admin'], 'academics-timetable-whole-school': [] }, problems: [] })
    const hits = reached(['apps/shell/src/pages/v2/timetable/cover/CoverTask.tsx'], shared, roles) as Hit[]
    expect(hits.map((h) => h.id)).toEqual(['academics-timetable-cover'])
    expect(hits.some((h) => h.unbuilt)).toBe(false)
  })
})

describe('a capture that waits for a role', { timeout: 30_000 }, () => {
  const personas = { admin: 'TenantAdmin', librarian: 'Staff', staff: 'Staff', teacher: 'Teacher' }
  const capture = (persona: string, more: object = {}) => ({ status: 'not built yet', route: '/home', persona, waitsForRole: persona, devices: ['phone'], themes: ['light'], ...more })
  const map = (waiting: object) => ({ personas, screens: { 'shell-today-today': { status: 'mapped', route: '/home', persona: 'admin' }, 'shell-today-today--as-staff': { status: 'mapped', route: '/home', persona: 'staff' }, waiting } })
  const on = (place?: string) => (place !== 'today' ? { roles: [] as string[], units: null, problems: [] } : { roles: ['admin', 'staff'], units: null, problems: [] })

  it('is listed as unbuilt and neither fails nor holds the page', () => {
    const m = map(capture('librarian'))
    expect(roleProblems(m, on)).toEqual([])
    expect(waitingCaptures(m)).toEqual(['waiting: waits for a librarian role (phone; light). Not built, not scored'])
    expect((reached(['apps/shell/src/pages/HomePage.tsx'], m, on) as Hit[]).map((r) => r.id)).not.toContain('waiting')
  })

  it('is refused for a role the app does have', () => {
    for (const persona of ['teacher', 'staff', 'admin']) {
      expect(waitProblem(capture(persona), personas)).toBe(`the app has the ${persona} role: build the capture and remove "waitsForRole"`)
    }
    expect(waitingCaptures(map(capture('teacher')))).toEqual([])
    expect(roleProblems(map(capture('staff')), on)).toContain('waiting: the app has the staff role: build the capture and remove "waitsForRole"')
  })

  it('stops counting once the app gains the role', () => {
    const gained = (persona: string) => persona
    expect(waitProblem(capture('librarian'), personas, gained)).toBe('the app has the librarian role: build the capture and remove "waitsForRole"')
    expect(waitingCaptures(map(capture('librarian')), gained)).toEqual([])
    expect(roleProblems(map(capture('librarian')), on, (p: string) => (p === 'librarian' ? p : runtimeRole(p, personas)))).toContain('waiting: the app has the librarian role: build the capture and remove "waitsForRole"')
  })

  it('cannot sit on a mapped capture or name another persona', () => {
    expect(waitProblem(capture('librarian', { status: 'mapped' }), personas)).toMatch(/only for a capture that is "not built yet"/)
    expect(waitProblem(capture('librarian', { waitsForRole: 'driver' }), personas)).toMatch(/must name the capture's own persona/)
  })
})

describe('a surface the frame draws over a page', { timeout: 30_000 }, () => {
  const off = () => ({ roles: [] as string[], units: null, problems: [] as string[] })
  const on = (place?: string) => (place !== 'today' ? off() : { roles: ['admin'], units: { 'shell-today-today': ['admin'] }, problems: [] as string[] })
  const capture = (place: string, more: object = {}) => ({ status: 'mapped', route: '/home', persona: 'admin', place, ...more })
  const map = (screens: object) => ({ personas: { admin: 'TenantAdmin' }, screens: { 'shell-today-today': capture('today/today'), ...screens } })
  const open = { open: { role: 'button', name: '^Search' } }

  it('is not held to the page under it', () => {
    expect(roleProblems(map({ 'shell-search-search': capture('search/search', open) }), on)).toEqual([])
    expect(offUnits(map({ 'shell-search-search': capture('search/search', { ...open, status: 'not built yet' }) }), on)).toEqual([])
  })

  it('still holds a unit of the page itself, opened or not, and a surface capture that opens nothing', () => {
    for (const [id, c] of [['shell-today-approvals', capture('today/approvals', open)], ['shell-today-counts', capture('today/counts')], ['shell-search-search', capture('search/search')]] as const) {
      expect(roleProblems(map({ [id]: c }), on)).toContain(`${id}: mapped, but ${id} is not on for admin in pages/v2/today/roles.ts, so /home doesn't draw it from the v2 page`)
    }
    expect(offUnits(map({ 'shell-today-approvals': capture('today/approvals', { ...open, status: 'not built yet' }) }), on)).toEqual(['shell-today-approvals'])
  })
})

describe('a switched-off view that shares its address with a page that is on', () => {
  const view = { unit: 'shell-today-approvals', v2: 'today', on: ['shell-today-today'] }
  const drew = (...units: string[]) => ({ ...view, marks: units, shown: units })

  it('passes when the v2 page says it drew a unit that is on', () => {
    expect(viewProblem(drew('shell-today-today'))).toBeNull()
  })

  it('passes when the old page draws it', () => {
    expect(viewProblem({ ...drew(), v2: null })).toBeNull()
  })

  it('fails when the v2 page draws the switched-off view, beside an on unit or alone', () => {
    for (const units of [['shell-today-approvals'], ['shell-today-today', 'shell-today-approvals']]) {
      expect(viewProblem(drew(...units))).toBe('the v2 page draws shell-today-approvals (data-unit)')
    }
  })

  it('fails when the v2 page does not say what it drew, or only says it out of sight', () => {
    for (const marks of [[], ['shell-today-counts']]) expect(viewProblem(drew(...marks))).toContain('draws this view, not the old page')
    expect(viewProblem({ ...view, marks: ['shell-today-today'], shown: [] })).toContain('draws this view, not the old page')
  })
})

describe('a route pointed at another page', { timeout: 30_000 }, () => {
  const router = 'apps/shell/src/router.tsx'
  const read = (r: string) => readFileSync(r, 'utf8')

  it('holds that page, though the router is no page file', () => {
    const now = read(router)
    const swapped = now.replace("path: '/schools',\n  component: SchoolsPage,", "path: '/schools',\n  component: HomePage,")
    expect(swapped).not.toBe(now)
    const moved = rebound((r: string) => (r === router ? swapped : read(r)))
    expect([...moved].map((m) => m.split('\u0000')[0])).toEqual(['/schools'])
    const map = { personas: {}, screens: { today: { route: '/schools', status: 'not built yet', persona: 'admin' } } }
    expect(reached([router], map, undefined, [], moved)).toMatchObject([{ id: 'today', unbuilt: true }])
  })

  it('finds nothing when no route changed', () => {
    expect(rebound(read).size).toBe(0)
  })
})
