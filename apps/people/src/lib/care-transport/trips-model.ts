/**
 * Trips today (people/transport/transport-overview): one row per route, and the children still
 * marked on a finished trip (edforge #2638, `GET /transport/trip-checks`, typed here until a
 * published package carries it).
 */
import type { BusTripDirection, TransportRouteResponseDto, TransportVehicleResponseDto, TripViewDto } from '@aibrains/shared-types'

export interface TripCheck {
  tripId: string
  routeId: string
  direction: BusTripDirection
  startedAt: string
  endedAt?: string
  status: 'checked' | 'open' | 'missed'
  checkedAt?: string
  checkedBy?: { role: string; name?: string }
  leftOnBoard: string[]
}

export interface TripRow {
  routeId: string
  /** The bus's own name, or the route's where no bus is set. */
  bus: string
  name: string
  stops: number
  /** The last stop the bus has reached, when the server keeps stop times. */
  at: number | null
  trip?: TripViewDto
  /** The day's latest finished trip. */
  last?: TripCheck
  /** Finished trips with a child never marked off: each needs a person until none is left (E-31). */
  marked: TripCheck[]
}

export function tripRows(
  routes: readonly TransportRouteResponseDto[],
  vehicles: readonly TransportVehicleResponseDto[],
  live: readonly TripViewDto[],
  checks: readonly TripCheck[],
): TripRow[] {
  const rows = routes
    .filter((r) => r.isActive)
    .map((route) => {
      const trip = live.find((t) => t.routeId === route.routeId)
      const passed = (trip as (TripViewDto & { stops?: { stopId: string; reachedAt?: string }[] }) | undefined)?.stops
      const reached = passed ? route.stops.reduce((last, s, i) => (passed.some((p) => p.stopId === s.stopId && p.reachedAt) ? i : last), -1) : -1
      const finished = checks.filter((c) => c.routeId === route.routeId && c.status !== 'open').sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      const bus = vehicles.find((v) => v.vehicleId === route.vehicleId)?.label
      return {
        routeId: route.routeId,
        bus: bus ?? route.name,
        name: [bus, route.name].filter(Boolean).join(' · '),
        stops: route.stops.length,
        at: trip && reached >= 0 ? reached : null,
        trip,
        last: finished[0],
        marked: finished.filter((c) => c.leftOnBoard.length > 0),
      }
    })
  // What needs a person comes first, then what is on the road.
  const rank = (r: TripRow) => (r.trip?.help || r.marked.length ? 0 : r.trip ? 1 : 2)
  return rows.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { numeric: true }))
}
