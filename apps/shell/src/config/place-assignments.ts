/**
 * What the server says a signed-in person is assigned to, beyond their school
 * role: a residence's warden, a bus's driver or helper. Each gives them that
 * design role's places (config/nav-v2). Set by PlaceAssignmentsSync; the
 * server still decides what any page may read.
 */
import { useSyncExternalStore } from 'react'

export type PlaceAssignment = 'warden' | 'driver' | 'helper'

export interface Assigned {
  schoolId: string | null
  held: readonly PlaceAssignment[]
}

const NONE: Assigned = { schoolId: null, held: [] }
let current: Assigned = NONE
const listeners = new Set<() => void>()

export function setAssigned(schoolId: string | null, held: readonly PlaceAssignment[]): void {
  if (current.schoolId === schoolId && current.held.join() === held.join()) return
  current = held.length ? { schoolId, held } : NONE
  for (const listener of listeners) listener()
}

/** The assignments held at this school. */
export const assignedAt = (schoolId: string | null): readonly PlaceAssignment[] => (schoolId && current.schoolId === schoolId ? current.held : NONE.held)

/** Every assignment the signed-in person holds at the school the frame was told about. */
export const assignedNow = (): readonly PlaceAssignment[] => current.held

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Re-renders when the assignments change. Call it wherever `v2Role` is read in render. */
export const useAssigned = (): Assigned => useSyncExternalStore(subscribe, () => current, () => current)
