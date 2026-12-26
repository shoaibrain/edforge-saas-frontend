/**
 * The helper's trip (people/transport/helper-trip): which stop the bus is on, where each child
 * stands, and the taps still waiting on this phone. The handover fields are edforge #2638
 * (switch acadTransportHandovers) and the families' changes (#2432), typed here until a
 * published package carries them.
 */
import type { MyTripDto, BusTripDirection } from '@aibrains/shared-types'

export interface Collector {
  collectorId: string
  name: string
  relationship?: string
}

export type Rider = MyTripDto['riders'][number] & {
  collectors?: Collector[]
  neverHandTo?: { name: string }[]
  mayWalkHome?: boolean
  notRiding?: { date: string; direction: BusTripDirection; by: { name: string } }[]
  otherCollector?: { date: string; collectorId: string; name: string; relationship?: string }[]
}

export interface Ride {
  tripId: string
  studentId: string
  boardedAt?: string
  droppedAt?: string
  notAtStopAt?: string
  staysOnBusAt?: string
  handover?: { to: 'collector' | 'alone' | 'school'; name?: string }
}

export type HelperTrip = Omit<MyTripDto, 'riders' | 'rides' | 'trip'> & {
  riders: Rider[]
  rides: Ride[]
  driverFirstName?: string
  /** The school's own values, only those it has set (edforge #2668). */
  rules?: { stopWaitMinutes?: number; noCollectPlace?: string; walkHomeFromGrade?: string }
  lastEmptyCheck?: { checkedAt: string; byFirstName?: string }
  trip: (NonNullable<MyTripDto['trip']> & { emptyCheckedAt?: string }) | null
}

type ScanEvent = 'boarded' | 'dropped' | 'notAtStop' | 'staysOnBus' | 'undo'

export interface Scan {
  studentId: string
  event: ScanEvent
  undoes?: Exclude<ScanEvent, 'undo'>
  at: string
  handedToCollectorId?: string
  handedTo?: 'alone' | 'school'
  waitedSeconds?: number
  mutationId: string
}

/** The server waits this long at a stop before a child can be recorded as not there. */
const STOP_WAIT_SECONDS = 120

/** The school may ask for a longer wait than the server's, never a shorter one. */
export const stopWaitSeconds = (minutes?: number) => Math.max(STOP_WAIT_SECONDS, (minutes ?? 0) * 60)

const FIELD = { boarded: 'boardedAt', dropped: 'droppedAt', notAtStop: 'notAtStopAt', staysOnBus: 'staysOnBusAt' } as const

/** The server's rides with the taps not yet sent laid over them. */
export function withTaps(rides: readonly Ride[], tripId: string, taps: readonly Scan[], riders: readonly Rider[]): Map<string, Ride> {
  const map = new Map(rides.filter((r) => r.tripId === tripId).map((r) => [r.studentId, { ...r }]))
  for (const tap of taps) {
    const ride: Ride = map.get(tap.studentId) ?? { tripId, studentId: tap.studentId }
    if (tap.event === 'undo') {
      delete ride[FIELD[tap.undoes!]]
      if (tap.undoes === 'dropped') delete ride.handover
    } else {
      ride[FIELD[tap.event]] = tap.at
      if (tap.handedToCollectorId) {
        const name = riders.find((r) => r.studentId === tap.studentId)?.collectors?.find((c) => c.collectorId === tap.handedToCollectorId)?.name
        ride.handover = { to: 'collector', name }
      } else if (tap.handedTo) ride.handover = { to: tap.handedTo }
    }
    map.set(tap.studentId, ride)
  }
  return map
}

export const notRiding = (rider: Rider, direction: BusTripDirection, today: string) =>
  rider.notRiding?.find((n) => n.date === today && n.direction === direction)

const stopOf = (rider: Rider, direction: BusTripDirection) => (direction === 'to_school' ? rider.pickupStopId : rider.dropStopId)

/** The stops with someone to pick up or drop, in the order this way runs them. */
export function tripStops(trip: HelperTrip, direction: BusTripDirection): MyTripDto['stops'] {
  const stops = trip.stops
  const ordered =
    direction === 'to_school'
      ? stops
      : stops.every((s) => s.dropTime)
        ? [...stops].sort((a, b) => a.dropTime!.localeCompare(b.dropTime!))
        : [...stops].reverse()
  return ordered.filter((s) => trip.riders.some((r) => stopOf(r, direction) === s.stopId))
}

export const ridersAt = (riders: readonly Rider[], stopId: string, direction: BusTripDirection) =>
  riders.filter((r) => stopOf(r, direction) === stopId)

/** Nothing more to do for this child at their stop. */
export function settled(ride: Ride | undefined, direction: BusTripDirection, excused: boolean): boolean {
  if (excused) return true
  if (!ride) return false
  if (direction === 'to_school') return !!(ride.boardedAt || ride.notAtStopAt)
  return !!(ride.droppedAt || ride.staysOnBusAt)
}

/** Got on, and not yet handed to anyone. A child staying on the bus is still on it. */
export const aboard = (rides: Map<string, Ride>): string[] => [...rides.values()].filter((r) => r.boardedAt && !r.droppedAt).map((r) => r.studentId)

/** The school day, `YYYY-MM-DD`, as the server dates not-riding notices. */
export const schoolDay = (now: Date, timeZone?: string) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
