/** Bus and route: the school's buses, its routes and riders, and the trip being driven. */
import { useMemo } from 'react'
import type {
  BusTripDirection,
  CreateRouteDto,
  CreateVehicleDto,
  StartTripDto,
  TransportVehicleResponseDto,
  UpdateRouteDto,
  UpdateVehicleDto,
} from '@aibrains/shared-types'
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '../../index'
import { countKeys } from '../useCounts'
import { asStaff, given, metaFor, seg, SLOW_MS, useKindRead, useKindWrite, withSchool, type Access, type Id, type KindRead } from './read'
import type { BusRoute, MyTrip, PutOnRoute, RiderScan, RidersLeftOn, RouteRider, StopEvent, StopEventOutcome, StudentBus, StudentRoute, Trip, UsualStopTime } from './unpublished'

const BASE = '/academics/transport'
type Items<T> = { items: T[] }
type WithoutSchool<T> = Omit<T, 'schoolId'>

/** What the server did with one scan. The type is not in shared-types yet (service: bus-tracking). */
export interface BoardingScanResult {
  mutationId: string
  studentId?: string
  /** `kept`: an earlier boarding, or a later drop, was already there. */
  result: 'recorded' | 'kept' | 'refused'
  code?: string
}

export interface RidersOn {
  direction?: BusTripDirection
  /** The riders of this date's weekday. */
  date?: string
}

export const transportKeys = {
  buses: (schoolId: Id) => ['transport-vehicles', schoolId] as const,
  routes: countKeys.transportRoutes,
  route: (schoolId: Id, routeId: Id) => ['transport-routes', schoolId, routeId] as const,
  riders: (schoolId: Id, routeId: Id, on: RidersOn = {}) => ['transport-routes', schoolId, routeId, 'riders', on] as const,
  live: (schoolId: Id) => ['transport-live', schoolId] as const,
  mine: (schoolId: Id) => ['transport-live', schoolId, 'mine'] as const,
  stopTimes: (schoolId: Id, routeId: Id, direction: BusTripDirection) => ['transport-stop-times', schoolId, routeId, direction] as const,
  leftOn: (schoolId: Id, routeId: Id, tripId: Id) => ['transport-live', schoolId, 'left-on', routeId, tripId] as const,
  assignment: (schoolId: Id, studentId: Id) => ['transport-assignment', schoolId, studentId] as const,
  studentBus: (schoolId: Id, studentId: Id, role?: string) => ['messages', 'student-bus', schoolId, studentId, role ?? null] as const,
}

/** The server refuses live buses unless both are on. */
const TRACKING = ['acadTransport', 'acadBusTracking'] as const
const STOP_TIMES = [...TRACKING, 'acadTransportStopTimes'] as const

const setup = (schoolId: Id) => [transportKeys.buses(schoolId), transportKeys.routes(schoolId)]
const trip = (schoolId: Id) => [transportKeys.live(schoolId), ['messages', 'student-bus', schoolId]]

export function useBuses(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: transportKeys.buses(schoolId),
    fetch: () => apiGet<Items<TransportVehicleResponseDto>>(`${BASE}/vehicles`, { schoolId }, asStaff),
    ready: !!schoolId, feature: 'acadTransport', canRead, staleTime: SLOW_MS,
  })
}

/** One bus. The server has no read for a single bus, so this is its row in the list. */
export function useBus(schoolId: Id, vehicleId: Id, access: Access = {}): KindRead<TransportVehicleResponseDto> {
  const list = useBuses(schoolId, access)
  return useMemo(() => {
    const bus = list.data?.items.find((v) => v.vehicleId === vehicleId)
    return { ...list, data: bus, state: list.state === 'ready' && !bus ? 'missing' : list.state }
  }, [list, vehicleId])
}

export function useCreateBus(schoolId: Id) {
  return useKindWrite((body: WithoutSchool<CreateVehicleDto>) => apiPost<TransportVehicleResponseDto>(`${BASE}/vehicles`, { ...body, schoolId }, asStaff), setup(schoolId))
}

/** `isActive: false` retires the bus. */
export function useUpdateBus(schoolId: Id, vehicleId: Id) {
  return useKindWrite(
    (body: UpdateVehicleDto) => apiPatch<TransportVehicleResponseDto>(withSchool(`${BASE}/vehicles/${seg(vehicleId ?? '')}`, schoolId ?? ''), body, asStaff),
    setup(schoolId),
  )
}

export function useRoutes(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: transportKeys.routes(schoolId),
    fetch: () => apiGet<Items<BusRoute>>(`${BASE}/routes`, { schoolId }, asStaff),
    ready: !!schoolId, feature: 'acadTransport', canRead, staleTime: SLOW_MS,
  })
}

export function useRoute(schoolId: Id, routeId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: transportKeys.route(schoolId, routeId),
    fetch: () => apiGet<BusRoute>(`${BASE}/routes/${seg(routeId ?? '')}`, { schoolId }, asStaff),
    ready: !!schoolId && !!routeId, feature: 'acadTransport', canRead,
  })
}

/** Who rides a route. Asking for one way or one date needs `acadTransportRiderDays`, and reads `off` without it. */
export function useRouteRiders(schoolId: Id, routeId: Id, { canRead, direction, date }: Access & RidersOn = {}) {
  return useKindRead({
    queryKey: transportKeys.riders(schoolId, routeId, { direction, date }),
    fetch: () => apiGet<Items<RouteRider> & { route: BusRoute }>(`${BASE}/routes/${seg(routeId ?? '')}/riders`, given({ schoolId, direction, date }), asStaff),
    ready: !!schoolId && !!routeId, feature: 'acadTransport', canRead,
  })
}

export function useCreateRoute(schoolId: Id) {
  return useKindWrite((body: WithoutSchool<CreateRouteDto>) => apiPost<BusRoute>(`${BASE}/routes`, { ...body, schoolId }, asStaff), setup(schoolId))
}

export function useUpdateRoute(schoolId: Id, routeId: Id) {
  return useKindWrite(
    (body: UpdateRouteDto) => apiPatch<BusRoute>(withSchool(`${BASE}/routes/${seg(routeId ?? '')}`, schoolId ?? ''), body, asStaff),
    [...setup(schoolId), ...trip(schoolId)],
  )
}

/** The route and stops a student rides, or null when they don't ride. */
export function useStudentRoute(schoolId: Id, studentId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: transportKeys.assignment(schoolId, studentId),
    fetch: () => apiGet<{ assignment: StudentRoute | null }>(`${BASE}/assignments/${seg(studentId ?? '')}`, { schoolId }, asStaff),
    ready: !!schoolId && !!studentId, feature: 'acadTransport', canRead,
  })
}

const riding = (schoolId: Id) => [...setup(schoolId), ['transport-assignment', schoolId], ...trip(schoolId)]

/** Send directions and days only while the school has `acadTransportRiderDays`: without it the server refuses the save. */
export function usePutOnRoute(schoolId: Id) {
  return useKindWrite(
    ({ studentId, ...body }: WithoutSchool<PutOnRoute> & { studentId: string }) =>
      apiPut<StudentRoute>(`${BASE}/assignments/${seg(studentId)}`, { ...body, schoolId }, asStaff),
    riding(schoolId),
  )
}

export function useTakeOffRoute(schoolId: Id) {
  return useKindWrite((studentId: string) => apiDelete<void>(withSchool(`${BASE}/assignments/${seg(studentId)}`, schoolId ?? ''), asStaff), riding(schoolId))
}

/** The trips on the road now, with each bus's last place. */
export function useLiveTrips(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: transportKeys.live(schoolId),
    fetch: () => apiGet<Items<Trip>>(`${BASE}/live`, { schoolId }, asStaff),
    ready: !!schoolId, feature: TRACKING, canRead, staleTime: 15 * 1000,
  })
}

/** The buses the signed-in person drives or rides as its helper, with who gets on where. */
export function useMyTrips(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: transportKeys.mine(schoolId),
    fetch: () => apiGet<Items<MyTrip>>(`${BASE}/my-trips`, { schoolId }, asStaff),
    ready: !!schoolId, feature: TRACKING, canRead, staleTime: 15 * 1000, awaitsRelease: true,
  })
}

/** The driver starts the trip. Their agreement to share the bus's place comes first, or the server refuses. */
export function useStartTrip(schoolId: Id, routeId: Id) {
  return useKindWrite(
    (body: WithoutSchool<StartTripDto>) => apiPost<Trip>(`${BASE}/routes/${seg(routeId ?? '')}/trips`, { ...body, schoolId }, asStaff),
    trip(schoolId),
  )
}

export function useEndTrip(schoolId: Id, routeId: Id) {
  return useKindWrite((tripId: string) => apiDelete<void>(withSchool(`${BASE}/routes/${seg(routeId ?? '')}/trips/${seg(tripId)}`, schoolId ?? ''), asStaff), trip(schoolId))
}

/** Students on and off the bus. Each scan carries its own `mutationId`, so sending one again changes nothing. A tap on a student, not a card, needs `useMyTrips` to be ready. */
export function useBoardStudents(schoolId: Id, routeId: Id, tripId: Id) {
  return useKindWrite(
    (scans: RiderScan[]) =>
      apiPost<{ results: BoardingScanResult[] }>(`${BASE}/routes/${seg(routeId ?? '')}/trips/${seg(tripId ?? '')}/scans`, { schoolId, scans }, asStaff),
    trip(schoolId),
  )
}

/** The driver's phone says when the bus reached or left a stop, up to 60 at a time. The server takes them from the trip's own driver only. */
export function useReachStops(schoolId: Id, routeId: Id, tripId: Id) {
  return useKindWrite(
    (events: StopEvent[]) =>
      apiPost<{ results: StopEventOutcome[] }>(`${BASE}/routes/${seg(routeId ?? '')}/trips/${seg(tripId ?? '')}/stops`, { schoolId, events }, asStaff),
    trip(schoolId),
  )
}

/** When the bus usually reaches each stop, learned from its last trips that way. */
export function useUsualStopTimes(schoolId: Id, routeId: Id, direction: BusTripDirection, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: transportKeys.stopTimes(schoolId, routeId, direction),
    fetch: () => apiGet<Items<UsualStopTime>>(`${BASE}/routes/${seg(routeId ?? '')}/stop-times`, { schoolId, direction }, asStaff),
    ready: !!schoolId && !!routeId, feature: STOP_TIMES, canRead, staleTime: SLOW_MS, awaitsRelease: true,
  })
}

/** Riders who got on a trip and were never marked off, a trip the server closed included. */
export function useRidersLeftOn(schoolId: Id, routeId: Id, tripId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: transportKeys.leftOn(schoolId, routeId, tripId),
    fetch: () => apiGet<RidersLeftOn>(`${BASE}/routes/${seg(routeId ?? '')}/trips/${seg(tripId ?? '')}/unaccounted`, { schoolId }, asStaff),
    ready: !!schoolId && !!routeId && !!tripId, feature: STOP_TIMES, canRead, staleTime: 15 * 1000, awaitsRelease: true,
  })
}

/** A student's bus today, for their family: stops, the trip, and when they got on and off. */
export function useStudentBus(schoolId: Id, studentId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: transportKeys.studentBus(schoolId, studentId, role),
    fetch: () => apiGet<{ bus: StudentBus | null }>(`${BASE}/students/${seg(studentId ?? '')}/bus`, { schoolId }, metaFor(role)),
    ready: !!schoolId && !!studentId, feature: TRACKING, canRead, staleTime: 15 * 1000,
  })
}
