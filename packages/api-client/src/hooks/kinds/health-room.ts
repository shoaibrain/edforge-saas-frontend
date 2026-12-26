/**
 * The health room: visits and medicine. The nurse and an organization admin
 * write; leaders read who is there; the server answers no one else.
 *
 * The shapes mirror shared-types 0.130 (academics/health-room.schema), which is
 * not on npm yet. Switch the imports when it is.
 */
import { apiGet, apiPatch, apiPost } from '../../index'
import { asStaff, FRESH_MS, seg, useKindRead, useKindWrite, type Access, type Id } from './read'

export const HEALTH_REASONS = ['headache', 'stomach_ache', 'injury', 'fever', 'feeling_sick', 'other'] as const
export const HEALTH_ACTIONS = ['rested', 'water', 'ice_pack', 'cleaned_bandaged', 'took_temperature', 'medicine_from_home'] as const
export const HEALTH_NEXT = ['back_to_class', 'stays_to_rest', 'going_home'] as const

export type HealthReason = (typeof HEALTH_REASONS)[number]
export type HealthAction = (typeof HEALTH_ACTIONS)[number]
export type HealthNext = (typeof HEALTH_NEXT)[number]
export type HealthStatus = 'not_written' | 'resting' | 'waiting_pickup' | 'back_in_class' | 'gone_home'

export interface HealthVisitSummary {
  visitId: string
  studentId: string
  studentName: string
  gradeLevel: string | null
  arrivedAt: string
  leftAt: string | null
  status: HealthStatus
}

/** With the reason: the nurse's list, or one visit an admin opened. */
export interface HealthVisitDetail extends HealthVisitSummary {
  why: HealthReason | null
  whyNote: string | null
  done: HealthAction[]
  then: HealthNext | null
  family: { toldAt: string; message: string; acknowledgedAt: string | null } | null
}

export type HealthDay =
  | { date: string; view: 'full'; open: HealthVisitDetail[]; earlier: HealthVisitDetail[]; totalToday: number }
  | { date: string; view: 'limited'; open: HealthVisitSummary[]; earlier: HealthVisitSummary[]; totalToday: number }

export interface MedicineDueItem {
  orderId: string
  studentId: string
  studentName: string
  gradeLevel: string | null
  medicine: string
  dose: string
  instructions: string | null
  writtenBy: 'family' | 'school'
  /** `null`: as needed. */
  dueTime: string | null
  given: { doseId: string; dueTime: string | null; at: string; by: string }[]
}

export interface HealthVisitWrite {
  why?: HealthReason
  whyNote?: string
  done?: HealthAction[]
  then?: HealthNext
  /** Sending it tells the family, once per visit. */
  familyMessage?: string
}

const base = '/academics/health-room'
const keys = {
  all: ['health-room'] as const,
  day: (schoolId: Id) => ['health-room', schoolId, 'day'] as const,
  medicine: (schoolId: Id) => ['health-room', schoolId, 'medicine'] as const,
  visit: (schoolId: Id, visitId: Id) => ['health-room', schoolId, 'visit', visitId] as const,
}

export function useHealthDay(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: keys.day(schoolId),
    fetch: () => apiGet<HealthDay>(base, { schoolId }, asStaff),
    ready: !!schoolId, feature: 'acadHealthRoom', canRead, staleTime: FRESH_MS,
  })
}

/** Medicine to give today. The server answers only the nurse and an organization admin. */
export function useMedicineDue(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: keys.medicine(schoolId),
    fetch: () => apiGet<{ date: string; items: MedicineDueItem[] }>(`${base}/medicine`, { schoolId }, asStaff),
    ready: !!schoolId, feature: 'acadHealthRoom', canRead, staleTime: FRESH_MS,
  })
}

/** One visit with its reason. The server records that it was opened. */
export function useHealthVisit(schoolId: Id, visitId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: keys.visit(schoolId, visitId),
    fetch: () => apiGet<HealthVisitDetail>(`${base}/visits/${seg(visitId ?? '')}`, { schoolId }, asStaff),
    ready: !!schoolId && !!visitId, feature: 'acadHealthRoom', canRead,
  })
}

export function useRecordVisit(schoolId: Id) {
  return useKindWrite(
    (input: HealthVisitWrite & { studentId: string; idempotencyKey: string }) =>
      apiPost<HealthVisitDetail>(`${base}/visits`, { schoolId, ...input }, asStaff),
    [keys.all],
  )
}

export function useUpdateVisit(schoolId: Id) {
  return useKindWrite(
    ({ visitId, ...input }: HealthVisitWrite & { visitId: string; leftAt?: string }) =>
      apiPatch<HealthVisitDetail>(`${base}/visits/${seg(visitId)}`, { schoolId, ...input }, asStaff),
    [keys.all],
  )
}

export function useGiveDose(schoolId: Id) {
  return useKindWrite(
    ({ orderId, ...input }: { orderId: string; studentId: string; dueTime?: string }) =>
      apiPost(`${base}/orders/${seg(orderId)}/doses`, { schoolId, ...input }, asStaff),
    [keys.all],
  )
}
