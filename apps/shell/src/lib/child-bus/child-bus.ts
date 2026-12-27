import type { StudentBusViewDto } from '@aibrains/shared-types'

export type Direction = 'to_school' | 'from_school'

export interface BusStopRow {
  stopId: string
  name: string
  /** "HH:MM" from the timetable, never a live estimate. */
  time?: string
  mine: boolean
}

/** Morning before noon, afternoon after, unless a trip is running and says which. */
export function directionOf(bus: Pick<StudentBusViewDto, 'trip'>, now: Date, timeZone?: string): Direction {
  if (bus.trip) return bus.trip.direction
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now))
  return hour < 12 ? 'to_school' : 'from_school'
}

/** The route in the order the bus runs it, on that trip's timetable; the child's own stop is marked. */
export function busStops(bus: Pick<StudentBusViewDto, 'stops' | 'pickupStopId' | 'dropStopId'>, direction: Direction): BusStopRow[] {
  const morning = direction === 'to_school'
  const ordered = morning ? bus.stops : afternoonOrder(bus.stops)
  const mine = morning ? bus.pickupStopId : bus.dropStopId
  return ordered.map((stop) => ({
    stopId: stop.stopId,
    name: stop.name,
    time: morning ? stop.pickupTime : stop.dropTime,
    mine: stop.stopId === mine,
  }))
}

export type BusPhase =
  /** No trip is running: the page shows the timetable. */
  | { kind: 'idle' }
  /** A trip is running. `asOf` is the bus's last fix; `stale` when there is none fresh. */
  | { kind: 'running'; asOf?: string; stale: boolean; boardedAt?: string; droppedAt?: string }

export function busPhase(bus: Pick<StudentBusViewDto, 'trip' | 'ride'>, mayFollow: boolean): BusPhase {
  if (!bus.trip || !mayFollow) return { kind: 'idle' }
  const asOf = bus.trip.position?.recordedAt
  return {
    kind: 'running',
    asOf,
    stale: bus.trip.stale || !asOf,
    boardedAt: bus.ride?.boardedAt,
    droppedAt: bus.ride?.droppedAt,
  }
}

/** The afternoon runs its own order: by drop time when every stop has one, else the morning order reversed. */
function afternoonOrder<T extends { dropTime?: string }>(stops: readonly T[]): T[] {
  return stops.every((s) => s.dropTime) ? [...stops].sort((a, b) => a.dropTime!.localeCompare(b.dropTime!)) : [...stops].reverse()
}

/** Whole minutes until the bus is expected at a stop, or undefined when there is nothing learned to say it from. */
export function minutesUntil(expectedAt: string | null | undefined, now: Date): number | undefined {
  if (!expectedAt) return undefined
  const minutes = Math.round((Date.parse(expectedAt) - now.getTime()) / 60_000)
  return minutes >= 1 ? minutes : undefined
}

/** How late the bus runs: the driver's report, else its pace against past trips. Early and on time say nothing. */
export function lateBy(trip: { lateMinutes?: number; delay?: { minutes: number } } | null | undefined): number | undefined {
  const minutes = trip?.delay?.minutes ?? trip?.lateMinutes
  return minutes && minutes > 0 ? minutes : undefined
}
