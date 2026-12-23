/**
 * Transport reads (contract at edforge 43002774d, batch 3): buses, routes,
 * a route's riders, the buses running now and one child's bus. Each read
 * waits for its feature switch, so a school without transport makes no call.
 */
import { useQuery } from '@tanstack/react-query'
import type {
  StudentBusViewDto,
  TransportRiderDto,
  TransportRouteResponseDto,
  TransportVehicleResponseDto,
  TripViewDto,
} from '@aibrains/shared-types'
import { useFeature } from '@edforge/api-client/features'
import { apiGet } from '../lib/api'

const transportKeys = {
  all: ['people', 'transport'] as const,
  vehicles: (schoolId: string) => [...transportKeys.all, 'vehicles', schoolId] as const,
  routes: (schoolId: string) => [...transportKeys.all, 'routes', schoolId] as const,
  route: (schoolId: string, routeId: string) => [...transportKeys.all, 'route', schoolId, routeId] as const,
  riders: (schoolId: string, routeId: string) => [...transportKeys.all, 'riders', schoolId, routeId] as const,
  live: (schoolId: string) => [...transportKeys.all, 'live', schoolId] as const,
  childBus: (schoolId: string, studentId: string) => [...transportKeys.all, 'child-bus', schoolId, studentId] as const,
}

const T = '/academics/transport'

export function useBuses(schoolId: string | null | undefined) {
  const on = useFeature('acadTransport')
  return useQuery<TransportVehicleResponseDto[]>({
    queryKey: transportKeys.vehicles(schoolId ?? ''),
    enabled: on && !!schoolId,
    staleTime: 60_000,
    queryFn: async () => (await apiGet<{ items: TransportVehicleResponseDto[] }>(`${T}/vehicles`, { schoolId })).items ?? [],
  })
}

export function useRoutes(schoolId: string | null | undefined) {
  const on = useFeature('acadTransport')
  return useQuery<TransportRouteResponseDto[]>({
    queryKey: transportKeys.routes(schoolId ?? ''),
    enabled: on && !!schoolId,
    staleTime: 60_000,
    queryFn: async () => (await apiGet<{ items: TransportRouteResponseDto[] }>(`${T}/routes`, { schoolId })).items ?? [],
  })
}

export function useRoute(schoolId: string | null | undefined, routeId: string | null | undefined) {
  const on = useFeature('acadTransport')
  return useQuery<TransportRouteResponseDto>({
    queryKey: transportKeys.route(schoolId ?? '', routeId ?? ''),
    enabled: on && !!schoolId && !!routeId,
    staleTime: 60_000,
    queryFn: () => apiGet<TransportRouteResponseDto>(`${T}/routes/${routeId}`, { schoolId }),
  })
}

/** The children on a route, with the stop each gets on and off at. */
export function useRouteRiders(schoolId: string | null | undefined, routeId: string | null | undefined) {
  const on = useFeature('acadTransport')
  return useQuery<TransportRiderDto[]>({
    queryKey: transportKeys.riders(schoolId ?? '', routeId ?? ''),
    enabled: on && !!schoolId && !!routeId,
    staleTime: 60_000,
    queryFn: async () =>
      (await apiGet<{ items: TransportRiderDto[] }>(`${T}/routes/${routeId}/riders`, { schoolId })).items ?? [],
  })
}

/** The trips running now. Polled while a page shows them, so lateness stays true (TR-3). */
export function useTripsNow(schoolId: string | null | undefined, refetchMs = 30_000) {
  const transport = useFeature('acadTransport')
  const tracking = useFeature('acadBusTracking')
  const on = transport && tracking
  return useQuery<TripViewDto[]>({
    queryKey: transportKeys.live(schoolId ?? ''),
    enabled: on && !!schoolId,
    refetchInterval: refetchMs,
    queryFn: async () => (await apiGet<{ items: TripViewDto[] }>(`${T}/live`, { schoolId })).items ?? [],
  })
}

/** One child's bus. `null` when the child has no bus. */
export function useChildBus(schoolId: string | null | undefined, studentId: string | null | undefined, refetchMs = 30_000) {
  const transport = useFeature('acadTransport')
  const tracking = useFeature('acadBusTracking')
  const on = transport && tracking
  return useQuery<StudentBusViewDto | null>({
    queryKey: transportKeys.childBus(schoolId ?? '', studentId ?? ''),
    enabled: on && !!schoolId && !!studentId,
    refetchInterval: refetchMs,
    queryFn: async () => (await apiGet<{ bus: StudentBusViewDto | null }>(`${T}/students/${studentId}/bus`, { schoolId })).bus ?? null,
  })
}
