// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { approvedRoutes, decidedRoutes, lockedRoutes, offRoutes, routeEntries, routesOf, strayRoutes, unapproved, unreadable } from './routes.mjs'

const people = `
const rootRoute = createRootRoute({ component: Layout })
const staffRoute = createRoute({ getParentRoute: () => rootRoute, path: '/staff', component: Staff })
const staffDetailRoute = createRoute({ getParentRoute: () => rootRoute, path: '/staff/$staffId', component: Detail })
const editRoute = createRoute({ getParentRoute: () => staffDetailRoute, path: 'edit', component: Edit })
export const router = createRemoteRouter({ routeTree: rootRoute.addChildren([staffRoute]), basepath: '/people' })
`

describe('no frame, no code, for routes (G-3)', () => {
  it('reads full paths through parents and the basepath', () => {
    expect(routesOf('people', people)).toEqual(['/people/staff', '/people/staff/$staffId', '/people/staff/$staffId/edit'])
  })

  it('reads the page a placePage route draws and its place', () => {
    const src = `const rootRoute = createRootRoute({ component: Layout })
const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/home', component: placePage('today', HomePage) })`
    expect(routeEntries('shell', src)).toEqual([{ route: '/home', component: 'HomePage', place: 'today', wrapper: 'placePage' }])
    expect(unreadable('shell', src.replace("placePage('today', HomePage)", 'placePage(PLACE, HomePage)'))).toEqual([expect.stringMatching(/placePage takes a place name/)])
  })

  it('still sees the place behind a route that redirects some roles before drawing it', () => {
    const src = `const rootRoute = createRootRoute({ component: Layout })
const TodayPlace = placePage('today', HomePage)
function HomeRoute() {
  return to ? <Navigate to={to} /> : <TodayPlace />
}
const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/home', component: Object.assign(HomeRoute, { preload: TodayPlace.preload }) })
const plainRoute = createRoute({ getParentRoute: () => rootRoute, path: '/today', component: TodayPlace })
const otherRoute = createRoute({ getParentRoute: () => rootRoute, path: '/other', component: Object.assign(Other, {}) })`
    const today = { component: 'HomePage', place: 'today', wrapper: 'placePage' }
    expect(routeEntries('shell', src)).toEqual([{ route: '/home', ...today }, { route: '/today', ...today }, { route: '/other', component: 'Other', place: null, wrapper: null }])
  })

  it('fails a new route with no approved place, the way #1385 added /drive', () => {
    const places = approvedRoutes({ places: [{ route: '/people/transport/drive', status: 'approved' }, { route: '/academics/inquiries', status: 'proposal' }] })
    expect(unapproved(['/drive', '/people/staff'], ['/people/staff'], places)).toEqual(['/drive'])
    expect(unapproved(['/people/transport/drive'], [], places)).toEqual([])
    expect(unapproved(['/academics/inquiries'], [], places)).toEqual(['/academics/inquiries'])
  })

  it("counts an approved view's own address, in a place or a shared kit, without its query", () => {
    const routes = approvedRoutes({
      places: [
        { route: '/home', status: 'approved', views: [{ status: 'approved', route: '/academics/students?view=table' }] },
        { status: 'proposal', views: [{ status: 'approved', route: '/drive' }] },
      ],
      kits: [{ views: [{ status: 'approved', route: '/settings/preferences?view=notifications' }, { status: 'proposal', route: '/lock' }] }],
    })
    expect([...routes].sort()).toEqual(['/academics/students', '/home', '/settings/preferences'])
  })

  it('matches path params whatever they are called and leaves dev pages alone', () => {
    const places = approvedRoutes({ places: [{ route: '/people/staff/$staffId', status: 'approved' }] })
    expect(unapproved(['/people/staff/$id', '/dev/table'], [], places)).toEqual([])
  })

  describe('a decided place', () => {
    const places = { places: [{ route: '/signup', status: 'decided' }, { route: '/join', status: 'parked' }] }
    const file = 'apps/shell/src/router.tsx'
    const declare = "createRoute({ getParentRoute: () => rootRoute, path: '/signup', component: Page })"
    const behind = `const Page = import.meta.env.PUBLIC_SIGNUP === 'on' ? Lazy : null\nconst rootRoute = createRootRoute({})\nconst r = Page ? [${declare}] : []\n`
    const open = `const rootRoute = createRootRoute({})\nconst r = [${declare}]\n`
    const judge = (head: string, base = '') => unapproved(['/signup'], base ? ['/signup'] : [], approvedRoutes(places), { decided: decidedRoutes(places), off: new Set(offRoutes(file, head)), baseOff: new Set(base ? offRoutes(file, base) : []) })

    it('passes behind a switch that is off', () => expect(judge(behind)).toEqual([]))
    it('fails when it is reachable', () => expect(judge(open)).toEqual(['/signup']))
    it('fails when the switch is taken away later', () => expect(judge(open, behind)).toEqual(['/signup']))
    it('does not take a DEV branch or a plain flag for a switch', () => {
      expect(offRoutes(file, behind.replace("import.meta.env.PUBLIC_SIGNUP === 'on'", 'import.meta.env.DEV'))).toEqual([])
      expect(offRoutes(file, behind.replace("import.meta.env.PUBLIC_SIGNUP === 'on'", 'flags.signup'))).toEqual([])
    })
    it('is still needed behind the switch: a parked place fails', () => {
      expect(unapproved(['/join'], [], approvedRoutes(places), { decided: decidedRoutes(places), off: new Set(['/join']) })).toEqual(['/join'])
    })
  })

  it('fails every new route while nothing is locked', () => {
    expect(unapproved(['/people/staff/new'], [], new Set())).toEqual(['/people/staff/new'])
  })

  it('holds a new route to the locked hashes where the design is not checked out', () => {
    const app = mkdtempSync(join(tmpdir(), 'routes-'))
    const put = (file: string, text: string) => {
      mkdirSync(dirname(join(app, file)), { recursive: true })
      writeFileSync(join(app, file), text)
    }
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd: app, stdio: 'pipe' })
    const router = (path: string) => `const rootRoute = createRootRoute({})\nconst r = createRoute({ getParentRoute: () => rootRoute, path: '${path}', component: Page })\n`
    const run = () => spawnSync('node', ['scripts/design-lock/routes.mjs', '--base', 'base'], { env: { ...process.env, DESIGN_GATE_APP: app, DESIGN_LOCKED_DIR: join(app, 'none') }, encoding: 'utf8' })
    try {
      put('apps/people/src/router.tsx', router('/staff'))
      put('design.lock.json', JSON.stringify({ routes: lockedRoutes({ places: [{ route: '/staff/$staffId', status: 'approved' }, { route: '/drive', status: 'proposal' }] }) }))
      git('init', '-q')
      git('add', '.')
      git('commit', '-qm', 'base')
      git('branch', 'base')
      put('apps/people/src/router.tsx', router('/staff/$id'))
      expect(run().status).toBe(0)
      for (const path of ['/drive', '/invented']) {
        put('apps/people/src/router.tsx', router(path))
        const res = run()
        expect(res.status).toBe(1)
        expect(res.stderr).toContain(`${path}  no approved screen`)
        expect(res.stderr).not.toContain('no places are locked yet')
      }
    } finally {
      rmSync(app, { recursive: true, force: true })
    }
  })

  it('reads a path a const names, so /drive through a const still fails', () => {
    const src = `const DRIVE = '/drive' as const\nconst rootRoute = createRootRoute({})\nconst driveRoute = createRoute({ getParentRoute: () => rootRoute, path: DRIVE, component: DrivePage })\n`
    expect(routesOf('shell', src)).toEqual(['/drive'])
    expect(unapproved(routesOf('shell', src), [], new Set())).toEqual(['/drive'])
  })

  it('fails a route whose path is computed, unless it is a redirect', () => {
    const src = `function page(path: string, component: () => null) {\n  return createRoute({ getParentRoute: () => rootRoute, path, component })\n}\nconst driveRoute = page('/drive', DrivePage)\nfunction legacyRoute(getParentRoute, path) {\n  return createRoute({ getParentRoute, path, beforeLoad: () => { throw redirect({ to: '/' }) } })\n}\nconst more = createRoute({ getParentRoute: () => rootRoute, path: \`\${BASE}/x\`, component: X })\n`
    expect(unreadable('apps/shell/src/router.tsx', src)).toEqual(['apps/shell/src/router.tsx:2 path path', 'apps/shell/src/router.tsx:8 path `${BASE}/x`'])
  })

  it('fails a route whose options are spread in, passed whole, or carry no path and no layout id', () => {
    const src = `const rootRoute = createRootRoute({ component: Layout })\nconst opts = { path: '/drive', component: Drive }\nconst a = createRoute({ getParentRoute: () => rootRoute, ...opts })\nconst b = createRoute(opts)\nconst c = createRoute({ getParentRoute: () => rootRoute, component: Drive })\nconst layout = createRoute({ getParentRoute: () => rootRoute, id: 'layout', component: Layout })\n`
    expect(unreadable('apps/shell/src/router.tsx', src)).toEqual([
      'apps/shell/src/router.tsx:3 options spread ...opts',
      'apps/shell/src/router.tsx:4 createRoute(opts) has no options object',
      'apps/shell/src/router.tsx:5 has no path',
    ])
  })

  it('follows a renamed import, a namespace and a const to the route factory', () => {
    const aliased = `import { createRootRoute, createRoute as cr } from '@tanstack/react-router'\nconst rootRoute = createRootRoute({})\nconst drive = cr({ getParentRoute: () => rootRoute, path: '/drive', component: Drive })\n`
    const spaced = `import * as R from '@tanstack/react-router'\nconst rootRoute = R.createRootRoute({})\nconst drive = R.createRoute({ getParentRoute: () => rootRoute, path: '/drive', component: Drive })\nexport const router = R.createRouter({ routeTree: rootRoute, basepath: '/people' })\n`
    const bound = `import * as R from '@tanstack/react-router'\nconst { createRoute: make } = R\nconst again = make\nconst rootRoute = R.createRootRoute({})\nconst drive = again({ getParentRoute: () => rootRoute, path: '/drive', component: Drive })\n`
    expect(routesOf('apps/shell/src/router.tsx', aliased)).toEqual(['/drive'])
    expect(routesOf('apps/people/src/router.tsx', spaced)).toEqual(['/people/drive'])
    expect(routesOf('apps/shell/src/router.tsx', bound)).toEqual(['/drive'])
  })

  it('fails a route declared outside the four routers', () => {
    expect(strayRoutes({
      'apps/people/src/routes/drive.tsx': `export const driveRoute = createRoute({ path: '/drive', component: Drive })`,
      'apps/people/src/router.tsx': `createRoute({ path: '/staff' })`,
      'apps/people/src/routes/drive.test.tsx': `createRoute({ path: '/x' })`,
      'apps/people/src/routes/staff.tsx': `export function Staff() { return null }`,
      'apps/people/src/routes/aliased.tsx': `import { createRoute as cr } from '@tanstack/react-router'\nexport const x = cr({ path: '/x' })`,
      'apps/people/src/routes/spaced.tsx': `import * as R from '@tanstack/react-router'\nexport const x = R.createRoute({ path: '/x' })`,
      'apps/people/src/routes/links.tsx': `import { Link, useNavigate } from '@tanstack/react-router'\nexport const RouteLink = Link`,
    })).toEqual(['apps/people/src/routes/drive.tsx', 'apps/people/src/routes/aliased.tsx', 'apps/people/src/routes/spaced.tsx'])
  })
})
