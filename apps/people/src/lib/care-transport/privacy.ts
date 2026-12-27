/**
 * What each reader may see about a child in care or on a bus. These pages say
 * where children are, so every field a page shows passes through here.
 *
 * - Crew (TR-8): drivers and bus aides see a child's first name and face only.
 * - Families (PC-1, TR-8): a parent sees their own children, and the bus only
 *   while a trip of that child's is running.
 */

import type { TripViewDto } from '@aibrains/shared-types'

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
