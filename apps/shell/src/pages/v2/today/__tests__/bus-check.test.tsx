import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { busCheck, type TripCheckRead } from '../model/bus-check'

const server = vi.hoisted(() => ({
  on: true,
  live: { state: 'ready', data: { items: [] as unknown[] }, stale: false, refetch: vi.fn() },
  checks: { data: undefined as unknown, isError: false, error: null as unknown, refetch: vi.fn() },
  asked: { enabled: false, routes: false },
}))
vi.mock('@tanstack/react-query', () => ({ useQuery: ({ enabled }: { enabled: boolean }) => { server.asked.enabled = enabled; return server.checks } }))
vi.mock('@edforge/api-client/features', () => ({ useFeatureSwitches: () => ({ isOn: () => server.on }) }))
vi.mock('@edforge/api-client/hooks', () => ({
  useLiveTrips: () => server.live,
  useRoutes: (_s: string, { canRead }: { canRead: boolean }) => { server.asked.routes = canRead; return { data: { items: [{ routeId: 'r', name: 'North route' }] } } },
}))

import { useBusCheck } from '../useBusCheck'

const check = (status: TripCheckRead['status'], leftOnBoard: string[]): TripCheckRead => ({ tripId: status, routeId: 'r', direction: 'from_school', status, leftOnBoard })
const run = () => renderHook(() => useBusCheck('s', '2027-02-10', { canRead: true, zone: 'America/Denver' })).result.current

beforeEach(() => {
  server.on = true
  server.live = { state: 'ready', data: { items: [] }, stale: false, refetch: vi.fn() }
  server.checks = { data: undefined, isError: false, error: null, refetch: vi.fn() }
})

describe('busCheck', () => {
  it('names a finished trip with a child still on board, not one still running', () => {
    const items = busCheck([], [check('open', ['a']), check('missed', ['a']), check('checked', [])], () => 'North route', () => '')
    expect(items).toEqual([{ key: 'left-missed', title: '1 child is still marked on North route', sub: 'Trip home ended without them marked off' }])
  })
})

describe('useBusCheck', () => {
  it('lists a call for help at the school’s time', () => {
    server.live.data.items = [{ tripId: 't', routeId: 'r', direction: 'from_school', help: { at: '2027-02-10T23:12:00Z' } }]
    expect(run().items).toEqual([{ key: 'help-t', title: 'The driver on North route asked for help', sub: 'At 4:12 PM · Trip home' }])
  })

  it('asks for no route names, and no checks, where there is nothing to ask', () => {
    server.on = false
    expect(run().items).toEqual([])
    expect(server.asked).toEqual({ enabled: false, routes: false })
  })

  it('offers to ask again when a read fails, and not where the server has nothing for this school', () => {
    server.checks = { data: undefined, isError: true, error: { response: { status: 500 } }, refetch: vi.fn() }
    run().retry!()
    expect(server.checks.refetch).toHaveBeenCalledOnce()
    server.checks = { data: undefined, isError: true, error: { response: { status: 404 } }, refetch: vi.fn() }
    expect(run().retry).toBeUndefined()
  })
})
