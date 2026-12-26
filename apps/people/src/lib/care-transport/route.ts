/**
 * A route (people-transport-route-detail; TR-3, TR-8).
 *
 * Morning and afternoon keep their own order and their own counts: the
 * morning runs by pickup times, the afternoon by drop times, and each stop
 * lists the children who get on (morning) or off (afternoon) there.
 *
 * The server keeps one stop list with a pickup and a drop time; a rider with no
 * `directions` rides both ways.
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
  const way = direction === 'morning' ? 'to_school' : 'from_school'
  const atStop = (s: RouteStop) =>
    riders.filter((r) => (!r.directions || r.directions.includes(way)) && (direction === 'morning' ? r.pickupStopId : r.dropStopId) === s.stopId).map((r) => r.studentId)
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
