import type { MyTripDto, TransportRouteResponseDto, TransportVehicleResponseDto } from '@aibrains/shared-types'
import { readApiError, isTransientError } from '@edforge/api-client/errors'

export interface AssignedRoute {
  routeId: string
  name: string
  stops: number
  riders: number
  /** First stop's pick-up time, `HH:MM`. */
  leaves?: string
  vehicle?: { label: string; registrationNumber: string }
  /** The route's stops in order, with their timetable times. */
  stopList: TransportRouteResponseDto['stops']
}

/** The routes this staff member drives: named on the route, or by the vehicle the route runs on. */
export function assignedRoutes(
  routes: readonly TransportRouteResponseDto[],
  vehicles: readonly TransportVehicleResponseDto[],
  staffId: string | undefined,
): AssignedRoute[] {
  if (!staffId) return []
  return routes
    .filter((route) => route.isActive)
    .flatMap((route) => {
      const vehicle = vehicles.find((v) => v.vehicleId === route.vehicleId)
      const drives = route.driverStaffId ? route.driverStaffId === staffId : vehicle?.driverStaffId === staffId
      if (!drives) return []
      return [
        {
          routeId: route.routeId,
          name: route.name,
          stops: route.stops.length,
          riders: route.riderCount,
          leaves: route.stops.find((stop) => stop.pickupTime)?.pickupTime,
          stopList: route.stops,
          ...(vehicle ? { vehicle: { label: vehicle.label, registrationNumber: vehicle.registrationNumber } } : {}),
        },
      ]
    })
}

/** A crew member's own read, as the routes they drive and the trips running on them. An aide's bus is not theirs to drive. */
export function crewRoutes(trips: readonly MyTripDto[] | undefined) {
  const own = (trips ?? []).filter((t) => t.crewRole === 'driver')
  return {
    routes: own.map((t): AssignedRoute => {
      const leaves = t.stops.find((stop) => stop.pickupTime)?.pickupTime
      return {
        routeId: t.routeId,
        name: t.routeName,
        stops: t.stops.length,
        riders: t.riders.length,
        leaves,
        stopList: t.stops,
        ...(t.vehicle ? { vehicle: { label: t.vehicle.label, registrationNumber: t.vehicle.plate ?? '' } } : {}),
      }
    }),
    running: own.flatMap((t) => (t.trip ? [t.trip] : [])),
  }
}

export interface DriveRun {
  routeId: string
  tripId: string
  direction: Direction
  startedAt: string
}

export type Direction = 'to_school' | 'from_school'

export interface DriveFix {
  latitude: number
  longitude: number
  accuracyM?: number
  headingDeg?: number
  speedKmh?: number
  recordedAt: string
}

/** Fixes one request may carry (the contract's limit). */
const FIXES_PER_REQUEST = 20
/** A phone that stays offline keeps this many of its newest fixes; the server keeps only the newest one anyway. */
export const QUEUE_LIMIT = 60
export const SEND_EVERY_MS = 15_000

export const RUN_STORAGE_KEY = 'edforge.drive.run'

export function defaultDirection(now: Date, timeZone?: string): Direction {
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now))
  return hour < 12 ? 'to_school' : 'from_school'
}

export function fixFromPosition(position: GeolocationPosition): DriveFix {
  const { latitude, longitude, accuracy, heading, speed } = position.coords
  return {
    latitude,
    longitude,
    ...(Number.isFinite(accuracy) && accuracy >= 0 ? { accuracyM: Math.min(accuracy, 5000) } : {}),
    ...(typeof heading === 'number' && Number.isFinite(heading) && heading >= 0 ? { headingDeg: heading % 360 } : {}),
    ...(typeof speed === 'number' && Number.isFinite(speed) && speed >= 0 ? { speedKmh: Math.min(speed * 3.6, 200) } : {}),
    recordedAt: new Date(position.timestamp).toISOString(),
  }
}

export function pushFix(queue: DriveFix[], fix: DriveFix): DriveFix[] {
  const next = [...queue, fix]
  return next.length > QUEUE_LIMIT ? next.slice(next.length - QUEUE_LIMIT) : next
}

/** The next request's fixes (oldest first) and the queue that remains once they are sent. */
export function takeBatch(queue: DriveFix[]): { batch: DriveFix[]; rest: (sent: DriveFix[]) => DriveFix[] } {
  const batch = queue.slice(-FIXES_PER_REQUEST)
  return { batch, rest: (sent) => queue.filter((f) => !sent.includes(f)) }
}

export type DriveFailure = 'ended' | 'not-driver' | 'consent' | 'running' | 'check-needed' | 'on-board' | 'aide-needed' | 'off' | 'offline' | 'other'

export function classifyFailure(error: unknown): DriveFailure {
  const { code } = readApiError(error)
  if (code === 'TRANSPORT_TRIP_ENDED') return 'ended'
  if (code === 'TRANSPORT_NOT_ROUTE_DRIVER' || code === 'TRANSPORT_NOT_TRIP_DRIVER') return 'not-driver'
  if (code === 'TRANSPORT_CONSENT_NEEDED') return 'consent'
  if (code === 'TRANSPORT_TRIP_RUNNING') return 'running'
  if (code === 'TRANSPORT_EMPTY_CHECK_NEEDED') return 'check-needed'
  if (code === 'TRANSPORT_RIDERS_UNACCOUNTED') return 'on-board'
  if (code === 'TRANSPORT_AIDE_REQUIRED') return 'aide-needed'
  if (code?.endsWith('_DISABLED')) return 'off'
  if (isTransientError(error)) return 'offline'
  return 'other'
}

export function readStoredRun(storage: Pick<Storage, 'getItem'>): DriveRun | null {
  try {
    const raw = storage.getItem(RUN_STORAGE_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<DriveRun>
    if (
      typeof value.routeId === 'string' &&
      typeof value.tripId === 'string' &&
      typeof value.startedAt === 'string' &&
      (value.direction === 'to_school' || value.direction === 'from_school')
    ) {
      return value as DriveRun
    }
  } catch {
    // an unreadable note is the same as none
  }
  return null
}
