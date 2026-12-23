// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { approvedRoutes, routesOf, unapproved } from './routes.mjs'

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
})
