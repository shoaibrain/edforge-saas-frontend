/**
 * Who may open each Residence and Transport view, and whether they act or
 * only read. Taken from the approved design (places.json at the 2.0.1 lock,
 * with the screens' corrections: the health room is the nurse's by day and
 * the warden's by night, the admin only reads it).
 *
 * These pages say where children are, so a persona not listed gets nothing:
 * the page shows NoAccess, never an empty frame.
 */

import type { Persona } from '@edforge/abac'

export type Access = 'act' | 'read' | 'none'

export type RtView =
  | 'care/overview'
  | 'care/out-passes'
  | 'rooms/rooms-beds'
  | 'rooms/room'
  | 'rooms/allocate'
  | 'night-attendance/roll'
  | 'sick-bay/sick-bay'
  | 'trips-today/overview'
  | 'trips-today/gate'
  | 'route/route'
  | 'add-route/add'
  | 'drive-mode/drive'
  | 'my-childs-bus/bus'
  | 'my-childs-bus/someone-else'
  | 'buses/vehicles'
  | 'buses/bus'
  | 'helper-trip/trip'
  | 'helper-trip/boarding'

interface Rule {
  act: readonly Persona[]
  read?: readonly Persona[]
}

const LEADERS = ['principal', 'vice-principal'] as const

export const RT_ACCESS: Record<RtView, Rule> = {
  'care/overview': { act: ['warden', 'admin'], read: LEADERS },
  'care/out-passes': { act: ['warden'], read: ['admin', ...LEADERS] },
  'rooms/rooms-beds': { act: ['warden', 'admin'], read: LEADERS },
  'rooms/room': { act: ['warden', 'admin'], read: ['principal'] },
  'rooms/allocate': { act: ['warden', 'admin'] },
  'night-attendance/roll': { act: ['warden'] },
  'sick-bay/sick-bay': { act: ['nurse', 'warden'], read: ['admin'] },
  'trips-today/overview': { act: ['admin'], read: LEADERS },
  'trips-today/gate': { act: ['admin'] },
  'route/route': { act: ['admin', 'driver', 'helper'], read: LEADERS },
  'add-route/add': { act: ['admin'] },
  'drive-mode/drive': { act: ['driver'] },
  'my-childs-bus/bus': { act: ['parent'] },
  'my-childs-bus/someone-else': { act: ['parent'] },
  'buses/vehicles': { act: ['admin'], read: LEADERS },
  'buses/bus': { act: ['admin'], read: LEADERS },
  'helper-trip/trip': { act: ['helper'] },
  'helper-trip/boarding': { act: ['driver', 'helper'] },
}

/** The most a user holding these personas may do on a view: act beats read. */
export function rtAccess(view: RtView, personas: readonly Persona[]): Access {
  const rule = RT_ACCESS[view]
  if (personas.some((p) => rule.act.includes(p))) return 'act'
  if (personas.some((p) => rule.read?.includes(p))) return 'read'
  return 'none'
}

/**
 * The health room has two halves of the day. By day the nurse runs it; by
 * night the warden does. Which half it is comes from the page (the school's
 * evening line), never from this rule.
 */
export type CareShift = 'day' | 'night'

export function healthRoomAccess(personas: readonly Persona[], shift: CareShift): Access {
  if (personas.includes('nurse') && shift === 'day') return 'act'
  if (personas.includes('warden') && shift === 'night') return 'act'
  if (personas.some((p) => p === 'nurse' || p === 'warden' || p === 'admin')) return 'read'
  return 'none'
}

/**
 * A driver acts only on the route they drive. A bus aide has no assignment
 * the app can read yet (edforge #2403), so no route is theirs until it lands.
 * Everyone else's access comes from {@link rtAccess}.
 */
export function routeAccess(
  personas: readonly Persona[],
  route: { driverStaffId?: string | null },
  staffId: string | null | undefined,
): Access {
  if (personas.includes('admin')) return 'act'
  if (personas.includes('driver') && !!staffId && route.driverStaffId === staffId) return 'act'
  if (personas.some((p) => (LEADERS as readonly Persona[]).includes(p))) return 'read'
  return 'none'
}
