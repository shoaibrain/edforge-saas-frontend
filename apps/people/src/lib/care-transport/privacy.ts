/**
 * What each reader may see about a child in care or on a bus. These pages say
 * where children are, so every field a page shows passes through here.
 *
 * - Health room (D-19, CR-8, PC-13): the reason, what was done, temperatures
 *   and doses go only to the nurse, and to the warden at night. Leaders see
 *   who, since when and what happens next. A teacher who teaches the child
 *   learns only that the student is in the health room, or back; any other
 *   teacher learns nothing (PC-8).
 * - Crew (TR-8): drivers and bus aides see a child's first name and face only.
 * - Families (PC-1, TR-8): a parent sees their own children, and the bus only
 *   while a trip of that child's is running.
 */

import type { TripViewDto } from '@aibrains/shared-types'
import type { Persona } from '@edforge/abac'
import type { CareShift } from './access'

/**
 * How much of a health-room visit a reader gets:
 * - `full`: reason, treatment, temperatures, doses, who was told.
 * - `summary`: who, since when, what next. No reason, no numbers.
 * - `presence`: only "in the health room" or "back".
 * - `none`: nothing; the visit doesn't show.
 */
export type HealthDetail = 'full' | 'summary' | 'presence' | 'none'

const SUMMARY_READERS: readonly Persona[] = ['admin', 'principal', 'vice-principal']

export function healthDetailFor(
  personas: readonly Persona[],
  shift: CareShift,
  reader: { teachesChild: boolean } = { teachesChild: false },
): HealthDetail {
  if (personas.includes('nurse')) return 'full'
  if (personas.includes('warden')) return shift === 'night' ? 'full' : 'summary'
  if (personas.some((p) => SUMMARY_READERS.includes(p))) return 'summary'
  if (personas.includes('teacher') && reader.teachesChild) return 'presence'
  return 'none'
}

export interface HealthVisit {
  studentId: string
  since: string
  next?: string | null
  reason?: string | null
  treatment?: string | null
  temperatures?: readonly { at: string; celsius: number }[]
  doses?: readonly { at: string; medicine: string; amount: string }[]
  told?: readonly string[]
  back?: boolean
}

export type VisibleHealthVisit =
  | { detail: 'full'; visit: HealthVisit }
  | { detail: 'summary'; visit: Pick<HealthVisit, 'studentId' | 'since' | 'next' | 'back'> }
  | { detail: 'presence'; visit: Pick<HealthVisit, 'studentId' | 'back'> }

/** The visit cut down to what the reader may see; `null` when they may see none of it. */
export function visibleHealthVisit(visit: HealthVisit, detail: HealthDetail): VisibleHealthVisit | null {
  switch (detail) {
    case 'full':
      return { detail, visit }
    case 'summary':
      return { detail, visit: { studentId: visit.studentId, since: visit.since, next: visit.next ?? null, back: visit.back } }
    case 'presence':
      return { detail, visit: { studentId: visit.studentId, back: visit.back } }
    default:
      return null
  }
}

export interface ChildForCrew {
  studentId: string
  firstName: string
  photoUrl?: string | null
}

/** A child as the crew may see them: first name and photo, nothing else. */
export function childForCrew(child: { studentId: string; firstName: string; photoUrl?: string | null }): ChildForCrew {
  return { studentId: child.studentId, firstName: child.firstName, photoUrl: child.photoUrl ?? null }
}

/**
 * A parent may follow a child's bus only for their own child, and only while
 * that child's trip is running. The server answers a running trip, or `null`
 * once the driver ends it; `null` closes the window. Outside it the page
 * shows the next trip, not the bus. A trip the driver forgets to end stays
 * open until the server closes it on its own (backend gap, 23 Dec).
 */
export function familyMayFollow(
  childId: string,
  ownChildIds: readonly string[],
  trip: Pick<TripViewDto, 'startedAt'> | null | undefined,
  now: Date,
): boolean {
  if (!ownChildIds.includes(childId)) return false
  if (!trip?.startedAt) return false
  const start = Date.parse(trip.startedAt)
  return !Number.isNaN(start) && now.getTime() >= start
}
