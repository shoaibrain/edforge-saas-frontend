/**
 * A route (people-transport-route-detail; TR-3, TR-8).
 *
 * Morning and afternoon keep their own order and their own counts: the
 * morning runs by pickup times, the afternoon by drop times, and each stop
 * lists the children who get on (morning) or off (afternoon) there.
 *
 * The server keeps one stop list with a pickup and a drop time, and every
 * rider rides both ways; riders who ride one way only, or on some days, wait
 * on the server (asked of the residence and transport backend lane, 23 Dec).
 */
import type { RouteStop, TransportRiderDto } from '@aibrains/shared-types'

export type Direction = 'morning' | 'afternoon'

export interface StopLine {
  stop: RouteStop
  /** HH:mm the bus is due, as the route sets it. */
  due?: string
  riderIds: string[]
}

export function routeStops(stops: readonly RouteStop[], riders: readonly TransportRiderDto[], direction: Direction): StopLine[] {
  const due = (s: RouteStop) => (direction === 'morning' ? s.pickupTime : s.dropTime)
  const atStop = (s: RouteStop) =>
    riders.filter((r) => (direction === 'morning' ? r.pickupStopId : r.dropStopId) === s.stopId).map((r) => r.studentId)
  const indexed = stops.map((stop, i) => ({ stop, i }))
  indexed.sort((a, b) => {
    const ta = due(a.stop)
    const tb = due(b.stop)
    if (ta && tb && ta !== tb) return ta < tb ? -1 : 1
    if (ta && !tb) return -1
    if (!ta && tb) return 1
    return direction === 'morning' ? a.i - b.i : b.i - a.i
  })
  return indexed.map(({ stop }) => ({ stop, due: due(stop), riderIds: atStop(stop) }))
}

/** Children riding this way: each counted once, at the stop they get on or off. */
export function ridersThisWay(lines: readonly StopLine[]): number {
  return new Set(lines.flatMap((l) => l.riderIds)).size
}
