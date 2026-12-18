import { apiDelete, apiGet, apiPost, apiPut } from '@edforge/api-client'
import {
  BUS_LOCATION_CONSENT_VERSION,
  type BusConsentDto,
  type TransportRouteResponseDto,
  type TransportVehicleResponseDto,
  type TripViewDto,
} from '@aibrains/shared-types'
import type { Direction, DriveFix } from './drive-model'

const BASE = '/academics/transport'

export interface ConsentState {
  consentVersion: string
  consent: BusConsentDto | null
}

export const driveKeys = {
  consent: (schoolId: string) => ['drive', 'consent', schoolId] as const,
  routes: (schoolId: string) => ['drive', 'routes', schoolId] as const,
  vehicles: (schoolId: string) => ['drive', 'vehicles', schoolId] as const,
  live: (schoolId: string) => ['drive', 'live', schoolId] as const,
}

export const getConsent = (schoolId: string) => apiGet<ConsentState>(`${BASE}/location-consent`, { schoolId })

export const grantConsent = (schoolId: string) =>
  apiPut<BusConsentDto>(`${BASE}/location-consent`, { schoolId, consentVersion: BUS_LOCATION_CONSENT_VERSION, accepted: true })

export const withdrawConsent = (schoolId: string) => apiDelete<BusConsentDto>(`${BASE}/location-consent`, { params: { schoolId } })

export const listRoutes = (schoolId: string) => apiGet<{ items: TransportRouteResponseDto[] }>(`${BASE}/routes`, { schoolId })

export const listVehicles = (schoolId: string) => apiGet<{ items: TransportVehicleResponseDto[] }>(`${BASE}/vehicles`, { schoolId })

export const listLive = (schoolId: string) => apiGet<{ items: TripViewDto[] }>(`${BASE}/live`, { schoolId })

export const startTrip = (schoolId: string, routeId: string, direction: Direction) =>
  apiPost<TripViewDto>(`${BASE}/routes/${encodeURIComponent(routeId)}/trips`, { schoolId, direction })

export const sendFixes = (schoolId: string, routeId: string, tripId: string, fixes: DriveFix[]) =>
  apiPost<{ kept: boolean }>(`${BASE}/routes/${encodeURIComponent(routeId)}/trips/${encodeURIComponent(tripId)}/locations`, { schoolId, fixes })

export const endTrip = (schoolId: string, routeId: string, tripId: string) =>
  apiDelete<void>(`${BASE}/routes/${encodeURIComponent(routeId)}/trips/${encodeURIComponent(tripId)}`, { params: { schoolId } })
