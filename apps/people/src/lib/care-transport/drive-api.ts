/**
 * The driver's two calls the shared transport reads don't carry yet: their
 * own agreement to share the bus's place, and the positions sent during a
 * trip. Routes, buses, live trips and start/end come from
 * `@edforge/api-client/hooks` (transport kind).
 */
import { apiGet, apiPost, apiPut } from '@edforge/api-client'
import { BUS_LOCATION_CONSENT_VERSION, type BusConsentDto } from '@aibrains/shared-types'
import type { DriveFix } from './drive-model'

const BASE = '/academics/transport'
const asStaff = { meta: { roleContext: 'Staff' as const, gracefulDegradation: true } }

export interface ConsentState {
  consentVersion: string
  consent: BusConsentDto | null
}

export const consentKey = (schoolId: string) => ['transport-consent', schoolId] as const

export const getConsent = (schoolId: string) => apiGet<ConsentState>(`${BASE}/location-consent`, { schoolId }, asStaff)

export const grantConsent = (schoolId: string) =>
  apiPut<BusConsentDto>(`${BASE}/location-consent`, { schoolId, consentVersion: BUS_LOCATION_CONSENT_VERSION, accepted: true }, asStaff)

export const sendFixes = (schoolId: string, routeId: string, tripId: string, fixes: DriveFix[]) =>
  apiPost<{ kept: boolean }>(`${BASE}/routes/${encodeURIComponent(routeId)}/trips/${encodeURIComponent(tripId)}/locations`, { schoolId, fixes }, asStaff)


/**
 * The walk to the back before the driver ends a trip (flag acadTransportHandovers, edforge #2638):
 * no one is on board. The server asks for it with TRANSPORT_EMPTY_CHECK_NEEDED.
 */
export function sendEmptyCheck(schoolId: string, routeId: string, tripId: string): Promise<unknown> {
  const body = { schoolId, checkedAt: new Date().toISOString(), mutationId: crypto.randomUUID() }
  return apiPost(`${BASE}/routes/${encodeURIComponent(routeId)}/trips/${encodeURIComponent(tripId)}/empty-check`, body, asStaff)
}

/** The driver asked for help: the trip says so on the office's Trips page until it ends. No message is sent. */
export const sendHelp = (schoolId: string, routeId: string, tripId: string) =>
  apiPost<unknown>(`${BASE}/routes/${encodeURIComponent(routeId)}/trips/${encodeURIComponent(tripId)}/events`, { schoolId, mutationId: crypto.randomUUID(), at: new Date().toISOString(), kind: 'help' }, asStaff)
