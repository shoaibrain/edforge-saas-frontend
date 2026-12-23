// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { approvedRoutes, routesOf, strayRoutes, unapproved, unreadable } from './routes.mjs'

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

  it('fails a new route with no approved place, the way #1385 added /drive', () => {
    const places = approvedRoutes({ places: [{ route: '/people/transport/drive', status: 'approved' }, { route: '/academics/inquiries', status: 'proposal' }] })
    expect(unapproved(['/drive', '/people/staff'], ['/people/staff'], places)).toEqual(['/drive'])
    expect(unapproved(['/people/transport/drive'], [], places)).toEqual([])
    expect(unapproved(['/academics/inquiries'], [], places)).toEqual(['/academics/inquiries'])
  })

  it('matches path params whatever they are called and leaves dev pages alone', () => {
    const places = approvedRoutes({ places: [{ route: '/people/staff/$staffId', status: 'approved' }] })
    expect(unapproved(['/people/staff/$id', '/dev/table'], [], places)).toEqual([])
  })

  it('fails every new route while nothing is locked', () => {
    expect(unapproved(['/people/staff/new'], [], new Set())).toEqual(['/people/staff/new'])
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

  it('fails a route declared outside the four routers', () => {
    expect(strayRoutes({
      'apps/people/src/routes/drive.tsx': `export const driveRoute = createRoute({ path: '/drive', component: Drive })`,
      'apps/people/src/router.tsx': `createRoute({ path: '/staff' })`,
      'apps/people/src/routes/drive.test.tsx': `createRoute({ path: '/x' })`,
      'apps/people/src/routes/staff.tsx': `export function Staff() { return null }`,
    })).toEqual(['apps/people/src/routes/drive.tsx'])
  })
})
