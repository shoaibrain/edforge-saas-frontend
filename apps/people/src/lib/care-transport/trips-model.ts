/**
 * Trips today (people/transport/transport-overview): one row per route, and the finished trips
 * no one confirmed empty (edforge #2638, `GET /transport/trip-checks`, typed here until a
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
  name: string
  stops: number
  /** The last stop the bus has reached, when the server keeps stop times. */
  at: number | null
  trip?: TripViewDto
  /** The day's latest check of a finished trip; a missed one outranks a later checked one. */
  check?: TripCheck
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
        name: [bus, route.name].filter(Boolean).join(' · '),
        stops: route.stops.length,
        at: trip && reached >= 0 ? reached : null,
        trip,
        check: finished.find((c) => c.status === 'missed') ?? finished[0],
      }
    })
  // What needs a person comes first, then what is on the road.
  const rank = (r: TripRow) => (r.check?.status === 'missed' ? 0 : r.trip ? 1 : 2)
  return rows.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { numeric: true }))
}
