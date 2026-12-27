import { describe, expect, it } from 'vitest'
import { crewRoutes, classifyFailure, defaultDirection, fixFromPosition, pushFix, QUEUE_LIMIT, readStoredRun, takeBatch, type DriveFix } from '../drive-model'

const err = (status: number, code?: string) => ({ response: { status, data: { code, message: 'x' } } })

describe('drive model', () => {
  it('reads the trip a failure means', () => {
    expect(classifyFailure(err(409, 'TRANSPORT_TRIP_ENDED'))).toBe('ended')
    expect(classifyFailure(err(403, 'TRANSPORT_NOT_ROUTE_DRIVER'))).toBe('not-driver')
    expect(classifyFailure(err(409, 'TRANSPORT_CONSENT_NEEDED'))).toBe('consent')
    expect(classifyFailure(err(409, 'TRANSPORT_TRIP_RUNNING'))).toBe('running')
    expect(classifyFailure(err(404, 'BUS_TRACKING_DISABLED'))).toBe('off')
    expect(classifyFailure(err(503))).toBe('offline')
    expect(classifyFailure({ message: 'Network Error' })).toBe('offline')
    expect(classifyFailure(err(400, 'SOMETHING'))).toBe('other')
  })

  it('maps a browser position to the contract and drops what it cannot trust', () => {
    const fix = fixFromPosition({
      coords: { latitude: 1, longitude: 2, accuracy: 12, heading: null, speed: 10 },
      timestamp: Date.parse('2026-12-18T07:00:00Z'),
    } as unknown as GeolocationPosition)
    expect(fix).toEqual({ latitude: 1, longitude: 2, accuracyM: 12, speedKmh: 36, recordedAt: '2026-12-18T07:00:00.000Z' })
  })

  it('keeps the newest fixes and sends at most 20 at a time', () => {
    let queue: DriveFix[] = []
    for (let i = 0; i < QUEUE_LIMIT + 5; i++) queue = pushFix(queue, { latitude: 0, longitude: i, recordedAt: new Date(i * 1000).toISOString() })
    expect(queue).toHaveLength(QUEUE_LIMIT)
    expect(queue[0].longitude).toBe(5)
    const { batch, rest } = takeBatch(queue)
    expect(batch).toHaveLength(20)
    expect(batch[19].longitude).toBe(QUEUE_LIMIT + 4)
    expect(rest(batch)).toHaveLength(QUEUE_LIMIT - 20)
  })

  it('goes to school in the morning and home after noon', () => {
    expect(defaultDirection(new Date(2026, 11, 18, 7))).toBe('to_school')
    expect(defaultDirection(new Date(2026, 11, 18, 15))).toBe('from_school')
  })

  it('ignores an unreadable stored trip', () => {
    expect(readStoredRun({ getItem: () => '{nope' })).toBeNull()
    expect(readStoredRun({ getItem: () => JSON.stringify({ routeId: 'r', tripId: 't', startedAt: 's', direction: 'to_school' }) })).toMatchObject({ tripId: 't' })
  })
})

it('knows the refusal for a missing bus helper', () => {
  expect(classifyFailure({ response: { status: 409, data: { code: 'TRANSPORT_AIDE_REQUIRED' } } })).toBe('aide-needed')
})

describe('crewRoutes', () => {
  const trip = { tripId: 't1', routeId: 'r1', direction: 'to_school' as const, startedAt: '2027-02-10T07:45:00Z', stale: false }
  const own = (crewRole: 'driver' | 'aide', routeId: string) => ({
    routeId, routeName: 'Mill Creek', crewRole, vehicle: { vehicleId: 'v', label: 'Bus 2', plate: 'SBX 4417' },
    stops: [{ stopId: 's1', name: 'Oak', pickupTime: '07:45' }], riders: [], trip: crewRole === 'driver' ? trip : null,
  })

  it('gives a crew driver their own buses and running trips, and never the bus they only help on', () => {
    const read = crewRoutes([own('driver', 'r1'), own('aide', 'r2')] as never)
    expect(read.routes).toEqual([expect.objectContaining({ routeId: 'r1', name: 'Mill Creek', leaves: '07:45', vehicle: { label: 'Bus 2', registrationNumber: 'SBX 4417' } })])
    expect(read.running).toEqual([trip])
  })

  it('is empty before the read lands', () => {
    expect(crewRoutes(undefined)).toEqual({ routes: [], running: [] })
  })
})
