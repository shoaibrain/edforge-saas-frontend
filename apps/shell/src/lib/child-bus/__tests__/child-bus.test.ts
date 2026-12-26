import { describe, it, expect } from 'vitest'
import { placeHref } from '../../../config/nav-v2'
import { busPhase, busStops, directionOf } from '../child-bus'

const STOPS = [
  { stopId: 'mc', name: 'Mill Creek bus stop', pickupTime: '07:45', dropTime: '16:40' },
  { stopId: 'mp', name: 'Mill Creek plaza', pickupTime: '08:12', dropTime: '16:22' },
  { stopId: 'sc', name: 'School', pickupTime: '08:44', dropTime: '16:10' },
]
const BUS = { stops: STOPS, pickupStopId: 'mp', dropStopId: 'mp' }
const TRIP = { routeId: 'r', tripId: 't', direction: 'to_school' as const, startedAt: '2027-02-10T07:45:00', stale: false }

describe('child bus model', () => {
  it('runs the morning on pickup times and rings the pickup stop', () => {
    expect(busStops(BUS, 'to_school')).toEqual([
      { stopId: 'mc', name: 'Mill Creek bus stop', time: '07:45', mine: false },
      { stopId: 'mp', name: 'Mill Creek plaza', time: '08:12', mine: true },
      { stopId: 'sc', name: 'School', time: '08:44', mine: false },
    ])
  })

  it('runs the afternoon backwards from school on drop times', () => {
    expect(busStops(BUS, 'from_school').map((s) => [s.name, s.time])).toEqual([
      ['School', '16:10'],
      ['Mill Creek plaza', '16:22'],
      ['Mill Creek bus stop', '16:40'],
    ])
  })

  it('keeps the afternoon’s own order when it differs from the morning reversed', () => {
    const own = [
      { stopId: 'ce', name: 'Cedar', pickupTime: '07:50', dropTime: '16:35' },
      { stopId: 'mp', name: 'Mill Creek plaza', pickupTime: '08:12', dropTime: '16:22' },
      { stopId: 'sc', name: 'School', pickupTime: '08:44', dropTime: '16:10' },
    ]
    expect(busStops({ ...BUS, stops: own }, 'from_school').map((s) => s.name)).toEqual(['School', 'Mill Creek plaza', 'Cedar'])
    const swapped = [own[1], own[0], own[2]]
    expect(busStops({ ...BUS, stops: swapped }, 'from_school').map((s) => s.name)).toEqual(['School', 'Mill Creek plaza', 'Cedar'])
  })

  it('takes the direction from the running trip, else the time of day', () => {
    expect(directionOf({ trip: { ...TRIP, direction: 'from_school' } }, new Date('2027-02-10T08:00:00'))).toBe('from_school')
    expect(directionOf({ trip: null }, new Date('2027-02-10T08:00:00'))).toBe('to_school')
    expect(directionOf({ trip: null }, new Date('2027-02-10T15:00:00'))).toBe('from_school')
  })

  it('shows no bus outside the follow window', () => {
    expect(busPhase({ trip: TRIP, ride: null }, false)).toEqual({ kind: 'idle' })
    expect(busPhase({ trip: null, ride: null }, true)).toEqual({ kind: 'idle' })
  })

  it('is stale with no fix, and carries the scans as they are', () => {
    expect(busPhase({ trip: TRIP, ride: null }, true)).toMatchObject({ kind: 'running', stale: true, asOf: undefined })
    const fixed = { ...TRIP, position: { latitude: 1, longitude: 2, recordedAt: '2027-02-10T08:04:00' } }
    expect(busPhase({ trip: fixed, ride: { boardedAt: '2027-02-10T08:12:00' } }, true)).toEqual({
      kind: 'running', asOf: '2027-02-10T08:04:00', stale: false, boardedAt: '2027-02-10T08:12:00', droppedAt: undefined,
    })
  })
})

describe('the bus page links', () => {
  it('resolves only for a school with the bus pages switched on', () => {
    expect(placeHref('my-childs-bus', 'parent', { studentId: 'k1' })).toBeNull()
    expect(placeHref('my-childs-bus', 'parent', { studentId: 'k1' }, true)).toBe('/home/bus/k1')
  })
})
