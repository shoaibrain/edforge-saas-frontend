/**
 * The sample school's buses, in the published shapes: the three buses and their routes, Bus 2's two
 * trips of the day and Ethan and Anna Carter's places. Times, plates, seats and riders are the ones
 * the approved Transport screens draw (route detail for the timetable, driver trip and parent bus for
 * the trips).
 *
 * Not held here: who else rides, Bus 1's and Bus 3's trips, and the times of their stops, which no
 * screen draws. Bus 3 has only the two stops a screen names of its five.
 *
 * Test only: never import this from application code.
 */

import { BUS_LOCATION_CONSENT_VERSION } from '@aibrains/shared-types'
import type { BusConsentDto, StudentBusViewDto, TransportRouteResponseDto, TransportVehicleResponseDto, TripViewDto } from '@aibrains/shared-types'
import { SAMPLE, relatedId, staffNamed, studentNamed } from '.'
import { at } from './day'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const stamp = { createdAt: at(SAMPLE.year.startDate, '08:00'), createdBy: staffNamed('Rachel Bennett').id, updatedAt: at(SAMPLE.year.startDate, '08:00'), updatedBy: staffNamed('Rachel Bennett').id, version: 1 }
const id = (kind: string, n: number) => relatedId(SCHOOL, `${kind}${String(n).padStart(6, '0')}`)

type Stop = readonly [name: string, pickupTime?: string, dropTime?: string]
interface Bus { n: number; plate: string; seats: number; route: string; riders: number; /** Bus 3's driver is the contractor's, not on the staff. */ driver?: string; stops: readonly Stop[] }
const BUSES: readonly Bus[] = [
  { n: 1, plate: 'SBX 3108', seats: 44, route: 'Ridgeton Center', riders: 44, driver: 'Gary Patterson', stops: [['Ridgeton Center bus stop'], ['Elm Street'], ['Sycamore Road'], ['Bridge Street'], ['Linden Square'], ['School']] },
  {
    n: 2, plate: 'SBX 4417', seats: 32, route: 'Mill Creek', riders: 29, driver: 'Robert Turner',
    // The afternoon has its own order: the plaza before Cedar.
    stops: [['Mill Creek bus stop', '07:45', '17:05'], ['Maple Avenue', '07:58', '16:53'], ['Mill Creek plaza', '08:12', '16:32'], ['Cedar', '08:21', '16:41'], ['Dogwood Drive', '08:30', '16:24'], ['School', '08:44', '16:10']],
  },
  { n: 3, plate: 'SBX 2290', seats: 41, route: 'Elm Street', riders: 41, stops: [['Elm Street'], ['School']] },
]
const stopId = (stop: string) => stop.toLowerCase().replaceAll(' ', '-')

export const SAMPLE_BUSES: readonly TransportVehicleResponseDto[] = BUSES.map((b) => ({
  schoolId: SCHOOL, vehicleId: id('b5', b.n), registrationNumber: b.plate, label: `Bus ${b.n}`, seats: b.seats, ...(b.driver && { driverStaffId: staffNamed(b.driver).id }), isActive: true, ...stamp,
}))
export const SAMPLE_ROUTES: readonly TransportRouteResponseDto[] = BUSES.map((b) => ({
  schoolId: SCHOOL, routeId: id('b6', b.n), name: b.route, vehicleId: id('b5', b.n), ...(b.driver && { driverStaffId: staffNamed(b.driver).id }), riderCount: b.riders, isActive: true, ...stamp,
  stops: b.stops.map(([name, pickupTime, dropTime]) => ({ stopId: stopId(name), name, ...(pickupTime && { pickupTime }), ...(dropTime && { dropTime }) })),
}))
export const BUS_2_ROUTE = SAMPLE_ROUTES[1]

/** Bus 2's trips on the sample day: it left on time, got to school 12 minutes late, and goes home at 4:10 PM. */
const TRIPS = [
  { tripId: id('b7', 1), direction: 'to_school', from: at(TODAY, '07:45'), to: at(TODAY, '08:56') },
  { tripId: id('b7', 2), direction: 'from_school', from: at(TODAY, '16:10'), to: at(TODAY, '17:05') },
] as const
/** Where the bus is does not come from the design: one invented point near the school's town. */
export const BUS_PLACE = { latitude: 39.74, longitude: -104.99 } as const
const STALE_AFTER_MS = 2 * 60_000

/** Bus 2's trip at a moment, its place sent that minute, or `lastFix` when the signal was lost. */
export function tripAt(now: string, lastFix = now): TripViewDto | null {
  const t = TRIPS.find((x) => x.from <= now && now <= x.to)
  if (!t) return null
  return {
    routeId: BUS_2_ROUTE.routeId, tripId: t.tripId, direction: t.direction, startedAt: t.from, vehicleId: BUS_2_ROUTE.vehicleId,
    position: { ...BUS_PLACE, recordedAt: lastFix }, stale: Date.parse(now) - Date.parse(lastFix) > STALE_AFTER_MS,
  }
}

/** Anna's stop is not drawn, only that she rides Bus 1. */
const PLACES = [
  { student: 'Ethan Carter', route: BUS_2_ROUTE, stop: 'Mill Creek plaza', on: at(TODAY, '08:12'), off: at(TODAY, '16:42') },
  { student: 'Anna Carter', route: SAMPLE_ROUTES[0], stop: 'Linden Square' },
] as const

/** A child's bus as their parent reads it at a moment; undefined for a student whose bus this school doesn't hold. */
export function childBus(studentId: string, now: string, trip: TripViewDto | null = tripAt(now)): StudentBusViewDto | undefined {
  const place = PLACES.find((p) => studentNamed(p.student).id === studentId)
  if (!place) return undefined
  const running = trip?.routeId === place.route.routeId ? trip : null
  const ride = !running || !('on' in place) ? null
    : running.direction === 'to_school' ? (now >= place.on ? { boardedAt: place.on } : null)
      : now >= place.off ? { droppedAt: place.off } : null
  return { studentId, routeId: place.route.routeId, routeName: place.route.name, pickupStopId: stopId(place.stop), dropStopId: stopId(place.stop), stops: place.route.stops, trip: running, ride }
}

/** The driver's yes to sharing the bus's place, given at the start of the year. */
export const consentOf = (staffId: string, grantedAt = stamp.createdAt): BusConsentDto => ({ schoolId: SCHOOL, staffId, consentVersion: BUS_LOCATION_CONSENT_VERSION, status: 'granted', grantedAt, updatedAt: grantedAt })
