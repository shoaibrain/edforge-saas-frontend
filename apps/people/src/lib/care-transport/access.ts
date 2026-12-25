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

/**
 * Views whose access is the same all day and for every record. The health
 * room depends on the time of day ({@link healthRoomAccess}) and a route on
 * whose route it is ({@link routeAccess}), so they are not answered here.
 */
export type RtView =
  | 'care/overview'
  | 'care/out-passes'
  | 'rooms/rooms-beds'
  | 'rooms/room'
  | 'rooms/allocate'
  | 'night-attendance/roll'
  | 'trips-today/overview'
  | 'trips-today/gate'
  | 'route/fee'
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
  // The organization admin can do everything in their own school.
  'night-attendance/roll': { act: ['warden', 'admin'] },
  'trips-today/overview': { act: ['admin'], read: LEADERS },
  'trips-today/gate': { act: ['admin'] },
  'route/fee': { act: ['admin'], read: LEADERS },
  'add-route/add': { act: ['admin'] },
  'drive-mode/drive': { act: ['driver'] },
  // The parent's jobs are the sheets (Someone else collects, Not riding); the bus itself is read.
  'my-childs-bus/bus': { act: [], read: ['parent'] },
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
 * A route (route/route). A driver acts only on the route they drive. A bus aide has no assignment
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

/**
 * Whether the server will take a new stay or a pass decision from them. It
 * admits the administration, and a residence head only where the school has
 * that switched on (`headTakes`).
 */
export function serverTakesIt(admin: boolean, personas: readonly Persona[], headTakes: boolean): boolean {
  return admin || personas.some((p) => (LEADERS as readonly Persona[]).includes(p) || (headTakes && p === 'warden'))
}
