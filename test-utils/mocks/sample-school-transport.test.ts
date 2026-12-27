// @vitest-environment node
// The sample school's buses answer as the server does, in the published shapes, at each moment the screens draw.
import { busConsentStateResponseSchema, busLiveResponseSchema, myTripsResponseSchema, studentBusViewSchema, transportRouteListResponseSchema, transportVehicleListResponseSchema } from '@aibrains/shared-types'
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { SAMPLE, samplePersona, staffNamed, studentNamed } from '../fixtures/sample-school'
import { at } from '../fixtures/sample-school/day'
import { BUS_2_ROUTE } from '../fixtures/sample-school/transport'
import { sampleDay } from '../../scripts/design-parity/common'
import { sampleSchoolHandlers } from './sample-school'
import { sampleScenarios } from './sample-school-scenarios'

const T = '/api/academics/transport'
const ETHAN = studentNamed('Ethan Carter').id
const ANNA = studentNamed('Anna Carter').id
const TODAY = SAMPLE.now.date
const morning = at(TODAY, '08:20')

function world(persona: string, now?: string, scenario?: string) {
  const handlers = [...(scenario ? sampleScenarios[scenario] : []), ...sampleSchoolHandlers({ persona, drawn: true, now })]
  return async (path: string, method = 'GET', body?: object) => {
    const res = await getResponse(handlers, new Request(`http://localhost${path}`, { method, ...(body && { body: JSON.stringify(body) }) }), { baseUrl: 'http://localhost' })
    if (!res) throw new Error(`The sample school does not answer ${path}`)
    return { status: res.status, body: res.status === 204 ? null : await res.json() }
  }
}
/** The world a parity capture opens: the state's moment and its own handlers. */
const capture = (persona: string, screen: string, state: string) => world(persona, sampleDay(screen, state), `${screen}:${state}`)
const childBusIn = async (state: string, child = ETHAN) => (await capture('parent', 'people-transport-parent-bus', state)(`${T}/students/${child}/bus`)).body.bus

describe('buses and routes', () => {
  it('three buses, 114 riders, and Robert Turner drives Bus 2 on Mill Creek', async () => {
    const ask = world('driver')
    const { items: buses } = transportVehicleListResponseSchema.parse((await ask(`${T}/vehicles`)).body)
    const { items: routes } = transportRouteListResponseSchema.parse((await ask(`${T}/routes`)).body)
    expect(buses.map((b) => `${b.label} ${b.registrationNumber} ${b.seats}`)).toEqual(['Bus 1 SBX 3108 44', 'Bus 2 SBX 4417 32', 'Bus 3 SBX 2290 41'])
    expect(routes.reduce((n, r) => n + r.riderCount, 0)).toBe(114)
    const mill = routes.find((r) => r.name === 'Mill Creek')!
    expect(mill).toMatchObject({ riderCount: 29, driverStaffId: samplePersona('driver').staffId, vehicleId: buses[1].vehicleId })
    expect(mill.stops.map((s) => `${s.pickupTime} ${s.name}`)).toEqual(['07:45 Mill Creek bus stop', '07:58 Maple Avenue', '08:12 Mill Creek plaza', '08:21 Cedar', '08:30 Dogwood Drive', '08:44 School'])
    expect(staffNamed('Robert Turner').id).toBe(mill.driverStaffId)
  })

  it('the driver reads Bus 2 as their own, with its riders and the running trip', async () => {
    const { items } = myTripsResponseSchema.parse((await capture('driver', 'people-transport-driver-trip', 'default')(`${T}/my-trips`)).body)
    expect(items).toMatchObject([{ routeId: BUS_2_ROUTE.routeId, crewRole: 'driver', driverFirstName: 'Robert', aideFirstName: 'Walter', trip: { direction: 'to_school' } }])
    expect(items[0].riders).toHaveLength(29)
  })

  it('a family reads neither the buses, the routes nor the live trips', async () => {
    for (const path of ['vehicles', 'routes', 'live', `routes/${BUS_2_ROUTE.routeId}`]) expect((await world('parent')(`${T}/${path}`)).status).toBe(403)
  })
})

describe('the driver’s trip', () => {
  const live = async (ask: ReturnType<typeof world>) => busLiveResponseSchema.parse((await ask(`${T}/live`)).body).items

  it.each(['default', 'delay', 'stand-in', 'stopped', 'offline', 'done'])('%s: the morning trip that left at 7:45 is running', async (state) => {
    expect(await live(capture('driver', 'people-transport-driver-trip', state))).toMatchObject([{ routeId: BUS_2_ROUTE.routeId, direction: 'to_school', startedAt: at(TODAY, '07:45'), stale: false }])
  })

  it('nothing runs before 7:45 or at 10:48, and a lost signal reads as old', async () => {
    expect(await live(capture('driver', 'people-transport-driver-trip', 'before'))).toEqual([])
    expect(await live(world('driver'))).toEqual([])
    expect(await live(capture('driver', 'people-transport-driver-trip', 'error'))).toMatchObject([{ stale: true, position: { recordedAt: at(TODAY, '08:03') } }])
  })

  it('starts, sends its place and ends once', async () => {
    const ask = world('driver', at(TODAY, '07:42'))
    expect(busConsentStateResponseSchema.parse((await ask(`${T}/location-consent`)).body).consent?.status).toBe('granted')
    const started = await ask(`${T}/routes/${BUS_2_ROUTE.routeId}/trips`, 'POST', { schoolId: SAMPLE.school.id, direction: 'to_school' })
    expect(started.status).toBe(201)
    expect((await ask(`${T}/routes/${BUS_2_ROUTE.routeId}/trips`, 'POST', { direction: 'to_school' })).body.code).toBe('TRANSPORT_TRIP_RUNNING')
    const trip = `${T}/routes/${BUS_2_ROUTE.routeId}/trips/${started.body.tripId}`
    expect((await ask(`${trip}/locations`, 'POST', {})).body).toEqual({ kept: true })
    expect((await ask(trip, 'DELETE')).status).toBe(204)
    expect(await live(ask)).toEqual([])
    expect((await ask(trip, 'DELETE')).body.code).toBe('TRANSPORT_TRIP_ENDED')
  })

  it('is not another person’s to start or end', async () => {
    expect((await world('helper')(`${T}/routes/${BUS_2_ROUTE.routeId}/trips`, 'POST', { direction: 'to_school' })).body.code).toBe('TRANSPORT_NOT_ROUTE_DRIVER')
    const helper = world('helper', morning)
    const [trip] = await live(helper)
    expect((await helper(`${T}/routes/${trip.routeId}/trips/${trip.tripId}`, 'DELETE')).status).toBe(403)
  })
})

describe('a parent’s bus page', () => {
  it('reads their own children only, and one child where the screen draws one', async () => {
    const names = async (ask: ReturnType<typeof world>) => (await ask('/api/academics/students')).body.items.map((s: { firstName: string }) => s.firstName).sort()
    expect(await names(world('parent'))).toEqual(['Anna', 'Ethan'])
    expect(await names(capture('parent', 'people-transport-parent-bus', 'two-children'))).toEqual(['Anna', 'Ethan'])
    expect(await names(capture('parent', 'people-transport-parent-bus', 'default'))).toEqual(['Ethan'])
    expect((await world('parent')(`${T}/students/${studentNamed('Zoe Morris').id}/bus`)).status).toBe(404)
  })

  it.each([
    ['default', { position: at(TODAY, '08:04'), ride: null }],
    ['on-board', { position: at(TODAY, '08:13'), ride: { boardedAt: at(TODAY, '08:12') } }],
    ['afternoon', { position: at(TODAY, '16:42'), ride: { droppedAt: at(TODAY, '16:42') } }],
    ['error', { position: at(TODAY, '08:03'), ride: null, stale: true }],
  ])('%s', async (state, { position, ride, stale = false }: { position: string; ride: object | null; stale?: boolean }) => {
    const bus = studentBusViewSchema.parse(await childBusIn(state))
    expect(bus).toMatchObject({ routeName: 'Mill Creek', pickupStopId: 'mill-creek-plaza', trip: { stale, position: { recordedAt: position } } })
    expect(bus.ride).toEqual(ride)
  })

  it('Anna rides Bus 1, whose trip is not held; a child with no bus has none', async () => {
    expect(studentBusViewSchema.parse(await childBusIn('two-children', ANNA))).toMatchObject({ routeName: 'Ridgeton Center', trip: null })
    expect(await childBusIn('no-bus')).toBeNull()
  })
})
