import { describe, expect, it } from 'vitest'
import type { RouteStop, TransportRiderDto } from '@aibrains/shared-types'
import { ridersThisWay, routeStops } from '../route'

const stops: RouteStop[] = [
  { stopId: 'mill', name: 'Mill Creek bus stop', pickupTime: '07:45', dropTime: '17:05' },
  { stopId: 'maple', name: 'Maple', pickupTime: '07:58' },
  { stopId: 'plaza', name: 'Plaza', pickupTime: '08:12', dropTime: '16:32' },
  { stopId: 'cedar', name: 'Cedar', pickupTime: '08:21', dropTime: '16:41' },
]
const rider = (studentId: string, pickupStopId: string, dropStopId: string): TransportRiderDto =>
  ({ studentId, routeId: 'bus-2', pickupStopId, dropStopId, startsOn: '2026-08-24' })
const riders = [rider('ethan', 'cedar', 'cedar'), rider('maya', 'plaza', 'cedar'), rider('leo', 'mill', 'plaza')]

describe('routeStops', () => {
  it('runs the morning by pickup time, with who gets on at each stop', () => {
    const lines = routeStops(stops, riders, 'morning')
    expect(lines.map((l) => [l.stop.stopId, l.due, l.riderIds])).toEqual([
      ['mill', '07:45', ['leo']],
      ['maple', '07:58', []],
      ['plaza', '08:12', ['maya']],
      ['cedar', '08:21', ['ethan']],
    ])
  })

  it('runs the afternoon by drop time, with who gets off, stops without a time last in reverse order', () => {
    const lines = routeStops(stops, riders, 'afternoon')
    expect(lines.map((l) => l.stop.stopId)).toEqual(['plaza', 'cedar', 'mill', 'maple'])
    expect(lines.find((l) => l.stop.stopId === 'cedar')?.riderIds).toEqual(['ethan', 'maya'])
  })

  it('counts each child once per way', () => {
    expect(ridersThisWay(routeStops(stops, riders, 'morning'))).toBe(3)
    expect(ridersThisWay(routeStops(stops, riders, 'afternoon'))).toBe(3)
  })
})
