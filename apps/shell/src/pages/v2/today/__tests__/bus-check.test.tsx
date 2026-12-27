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
    const items = busCheck([], [check('open', ['a']), check('missed', ['a']), check('checked', [])], [], () => 'North', () => '')
    expect(items).toEqual([{ key: 'left-missed', kind: 'left', title: '1 student may still be on the North bus', sub: 'The afternoon trip ended and no one recorded the student getting off. Have someone check the bus now.' }])
  })

  it('keeps yesterday’s student after midnight, on a trip never ended too', () => {
    const [item] = busCheck([], [], [check('open', ['a', 'b'])], () => undefined, () => '')
    expect(item.title).toBe('2 students may still be on a bus')
    expect(item.sub).toBe('Yesterday’s afternoon trip was never ended and no one recorded them getting off. Have someone check the bus now.')
  })
})

describe('useBusCheck', () => {
  it('lists a call for help at the school’s time', () => {
    server.live.data.items = [{ tripId: 't', routeId: 'r', direction: 'from_school', help: { at: '2027-02-10T23:12:00Z' } }]
    expect(run().items).toEqual([{ key: 'help-t', kind: 'help', title: 'The driver on North route asked for help', sub: 'At 4:12 PM, on the way home. This stays here until the trip ends.' }])
  })

  it('asks for no route names, and no checks, where there is nothing to ask', () => {
    server.on = false
    expect(run().items).toEqual([])
    expect(server.asked).toEqual({ enabled: false, routes: false })
  })

  it('offers to ask again when a read fails, and not where the server has nothing for this school', () => {
    server.checks = { data: undefined, isError: true, error: { response: { status: 500 } }, refetch: vi.fn() }
    run().retry!()
    // Today’s and yesterday’s.
    expect(server.checks.refetch).toHaveBeenCalledTimes(2)
    server.checks = { data: undefined, isError: true, error: { response: { status: 404 } }, refetch: vi.fn() }
    expect(run().retry).toBeUndefined()
  })
})
