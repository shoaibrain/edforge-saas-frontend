/**
 * The sample school's buses, in the published shapes: the three buses and their routes, Bus 2's two
 * trips of the day and Ethan and Anna Carter's places. Times, plates, seats and riders are the ones
 * the approved Transport screens draw (route detail for the timetable, driver trip and parent bus for
 * the trips).
 *
 * Also held: who rides Bus 2 and from which stop, and each bus's papers with their end dates.
 *
 * Not held here: who rides Bus 1 and Bus 3, their trips, and the times of their stops, which no
 * screen draws. Bus 3 has only the two stops a screen names of its five.
 *
 * Test only: never import this from application code.
 */

import { BUS_LOCATION_CONSENT_VERSION } from '@aibrains/shared-types'
import type { BusConsentDto, RecordDocumentResponseDto, StudentBusViewDto, TransportRiderDto, TransportRouteResponseDto, TransportVehicleResponseDto, TripViewDto } from '@aibrains/shared-types'
import { SAMPLE, relatedId, staffNamed, studentNamed } from '.'
import { at } from './day'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const stamp = { createdAt: at(SAMPLE.year.startDate, '08:00'), createdBy: staffNamed('Rachel Bennett').id, updatedAt: at(SAMPLE.year.startDate, '08:00'), updatedBy: staffNamed('Rachel Bennett').id, version: 1 }
const id = (kind: string, n: number) => relatedId(SCHOOL, `${kind}${String(n).padStart(6, '0')}`)

type Stop = readonly [name: string, pickupTime?: string, dropTime?: string, landmark?: string]
interface Bus { n: number; /** Who rides each way, where the screens say. */ ways?: { to_school: number; from_school: number }; plate: string; seats: number; route: string; riders: number; /** Bus 3's driver is the contractor's, not on the staff. */ driver?: string; aide?: string; stops: readonly Stop[] }
const BUSES: readonly Bus[] = [
  { n: 1, plate: 'SBX 3108', seats: 44, route: 'Ridgeton Center', riders: 44, driver: 'Gary Patterson', aide: 'Mary Bennett', stops: [['Ridgeton Center bus stop'], ['Elm Street'], ['Sycamore Road'], ['Bridge Street'], ['Linden Square'], ['School']] },
  {
    n: 2, plate: 'SBX 4417', seats: 32, route: 'Mill Creek', riders: 29, driver: 'Robert Turner', aide: 'Walter Dawson', ways: { to_school: 29, from_school: 24 },
    // The afternoon has its own order: the plaza before Cedar.
    stops: [
      ['Mill Creek bus stop', '07:45', '17:05', 'By the post office'], ['Maple Avenue', '07:58', '16:53', 'The bridge, school side'], ['Mill Creek plaza', '08:12', '16:32', 'Grace Church, by the cell tower'],
      ['Cedar', '08:21', '16:41', 'Clinic parking lot'], ['Dogwood Drive', '08:30', '16:24', 'Gas station, river side'], ['School', '08:44', '16:10', 'East gate'],
    ],
  },
  { n: 3, plate: 'SBX 2290', seats: 41, route: 'Elm Street', riders: 41, stops: [['Elm Street'], ['School']] },
]
const stopId = (stop: string) => stop.toLowerCase().replaceAll(' ', '-')

export const SAMPLE_BUSES: readonly TransportVehicleResponseDto[] = BUSES.map((b) => ({
  schoolId: SCHOOL, vehicleId: id('b5', b.n), registrationNumber: b.plate, label: `Bus ${b.n}`, seats: b.seats, busColour: 'Yellow', ...(b.driver && { driverStaffId: staffNamed(b.driver).id }), ...(b.aide && { aideStaffId: staffNamed(b.aide).id }), isActive: true, ...stamp,
}))
export const SAMPLE_ROUTES: readonly TransportRouteResponseDto[] = BUSES.map((b) => ({
  schoolId: SCHOOL, routeId: id('b6', b.n), name: b.route, vehicleId: id('b5', b.n), ...(b.driver && { driverStaffId: staffNamed(b.driver).id }), ...(b.aide && { aideStaffId: staffNamed(b.aide).id }), riderCount: b.riders, ...(b.ways && { ridersByDirection: b.ways }), isActive: true, ...stamp,
  stops: b.stops.map(([name, pickupTime, dropTime, landmark]) => ({ stopId: stopId(name), name, ...(landmark && { landmark }), ...(pickupTime && { pickupTime }), ...(dropTime && { dropTime }) })),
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

/** Bus 2's riders by morning stop, as route detail draws them; `home` is how many of each stop's first names also ride in the afternoon. */
const MORNING: ReadonlyArray<readonly [stop: string, names: string, home: number]> = [
  ['Mill Creek bus stop', 'Dylan Brooks,Leah Richardson,Miles Lee', 3],
  ['Maple Avenue', 'Amelia Adams,Owen Wright,Julian Snyder,Liam Parker,Colin Reyes,Seth Chavez', 6],
  ['Mill Creek plaza', 'Zoe Morris,Theo Richardson,Lily Rogers,Logan Coleman,Ethan Carter', 4],
  ['Cedar', 'Aaron Thomas,Aria Watson,Simon Myers,Penelope Cooper,Andrew Morales,Naomi Wood,Isaac Lewis', 2],
  ['Dogwood Drive', 'Nora Edwards,Felix Washington,June Palmer,Lucas Ross,Emily Lewis,Tessa Brown,Ivy Graham,Maya Thomas', 8],
]

export function routeRiders(routeId: string): TransportRiderDto[] {
  if (routeId !== BUS_2_ROUTE.routeId) return []
  return MORNING.flatMap(([stop, names, home]) =>
    names.split(',').map((name, i): TransportRiderDto => {
      // Ethan gets on at the plaza and goes home from Cedar.
      const ethan = name === 'Ethan Carter'
      return {
        studentId: studentNamed(name).id, routeId, pickupStopId: stopId(stop), dropStopId: stopId(ethan ? 'Cedar' : stop), startsOn: SAMPLE.year.startDate,
        ...(i >= home && !ethan && { directions: ['to_school'] }),
        // His mother told the school he isn't riding this morning.
        ...(name.startsWith('Logan ') && { notRiding: [{ changeId: 'chg-logan', direction: 'to_school', date: SAMPLE.now.date, by: { name: 'Kristen Coleman', relation: 'mother' } }] }),
      }
    }),
  )
}

/** Each bus's registration, insurance and inspection end dates, as the buses page draws them. */
const PAPER_ENDS: ReadonlyArray<readonly [registration: string, insurance: string, inspection: string]> = [
  ['2028-08-31', '2027-03-01', '2027-07-20'],
  ['2028-08-31', '2027-05-21', '2027-02-16'],
  ['2028-08-31', '2027-03-29', '2027-06-15'],
]
const PAPER_KINDS = ['vehicle_registration', 'vehicle_insurance', 'vehicle_inspection'] as const

export function vehiclePapers(vehicleId: string): RecordDocumentResponseDto[] {
  const n = SAMPLE_BUSES.findIndex((b) => b.vehicleId === vehicleId)
  if (n < 0) return []
  return PAPER_KINDS.map((documentType, i) => ({
    documentId: relatedId(vehicleId, `e${String(i).padStart(7, '0')}`), ownerType: 'vehicle', ownerId: vehicleId, schoolId: SCHOOL, documentType,
    fileName: `bus-${n + 1}-${documentType}.pdf`, fileType: 'application/pdf', fileSize: 48_000, expiresOn: PAPER_ENDS[n][i], status: 'ready', uploadedAt: stamp.createdAt, uploadedBy: stamp.createdBy,
  }))
}

/** The school's own transport rules, as the frame draws them (TR-1..TR-8). */
export const TRANSPORT_RULES = {
  busAideRequired: true, womanAideWhereGirlsRide: true, emptyBusCheckRequired: true, stopWaitMinutes: 2, walkHomeFromGrade: '6',
  noCollectPlace: 'the homework club', missingToPrincipalMinutes: 10, afternoonChangeCutoff: '11:30',
  requiredPapers: ['vehicle_registration', 'vehicle_insurance', 'vehicle_inspection', 'vehicle_other'], paperReminderDays: 14, nonStaffCrewTripLogin: false,
}
