/**
 * The lens on `/calendar` (SET-B12a): which part of the school's calendar a
 * person is looking at. The server has no per-class event feed, so a lens is a
 * real layer set, not an invented one: "Me" is the days that affect a person
 * (closures, staff days, approved leave), "My classes" is the teaching
 * calendar (school events, closures, terms and exam weeks), and "Whole school"
 * is every layer the person may read. The layer list inside a lens still
 * refines it, and a choice outside the lens is kept for when it returns.
 */
import type { SchoolRole } from '@edforge/types'
import type { LayerId } from './search'

export const CALENDAR_LENSES = ['me', 'classes', 'school'] as const
export type CalendarLens = (typeof CALENDAR_LENSES)[number]

const LAYER_ORDER: readonly LayerId[] = ['events', 'closures', 'terms', 'staff', 'fees', 'leave']

const LENS_LAYERS: Record<CalendarLens, readonly LayerId[]> = {
  me: ['closures', 'staff', 'leave'],
  classes: ['events', 'closures', 'terms'],
  school: ['events', 'closures', 'terms', 'staff', 'fees', 'leave'],
}

export function isCalendarLens(value: unknown): value is CalendarLens {
  return typeof value === 'string' && (CALENDAR_LENSES as readonly string[]).includes(value)
}

/** The layers a lens offers, in the canonical order, limited to what the person may read. */
export function lensLayers(lens: CalendarLens, permitted: readonly LayerId[]): LayerId[] {
  const allowed = LENS_LAYERS[lens]
  return LAYER_ORDER.filter((id) => permitted.includes(id) && allowed.includes(id))
}

export function defaultLensFor(input: { roles: readonly SchoolRole[]; portalOnly: boolean }): CalendarLens {
  if (input.portalOnly) return 'me'
  if (input.roles.includes('Teacher')) return 'classes'
  return 'school'
}

/**
 * What a role may see inside a lens (FS-20, CL-2): a nurse sees closures and
 * whole-staff days, an accountant fee dates and closures, and nothing outside
 * that. Everyone else keeps the lens's own layers. A person with any other role
 * at the school keeps those roles' view.
 */
const ROLE_LAYERS: Partial<Record<SchoolRole, readonly LayerId[]>> = {
  Nurse: ['closures', 'staff'],
  Accountant: ['fees', 'closures'],
}

export function restrictLayersByRole(roles: readonly SchoolRole[], layers: readonly LayerId[]): LayerId[] {
  if (roles.length === 0 || !roles.every((role) => ROLE_LAYERS[role])) return [...layers]
  const allowed = new Set(roles.flatMap((role) => ROLE_LAYERS[role] ?? []))
  return layers.filter((id) => allowed.has(id))
}

export type LensWord = 'school' | 'yours' | 'me' | 'health' | 'fees'

/** The word that names a lens for this person: "Whole school", "Yours", "Health room", "Fee dates". */
export function lensWord(lens: CalendarLens, roles: readonly SchoolRole[]): LensWord {
  if (roles.length > 0 && roles.every((r) => r === 'Nurse')) return 'health'
  if (roles.length > 0 && roles.every((r) => r === 'Accountant')) return 'fees'
  if (lens === 'classes') return 'yours'
  return lens === 'me' ? 'me' : 'school'
}

/** The lenses offered in the one toolbar row; a nurse or an accountant has only their own. */
export function lensOptionsFor(roles: readonly SchoolRole[], portalOnly: boolean): CalendarLens[] {
  if (portalOnly) return ['me']
  if (restrictLayersByRole(roles, LAYER_ORDER).length < LAYER_ORDER.length) return ['school']
  return roles.includes('Teacher') ? ['classes', 'me', 'school'] : ['school', 'classes', 'me']
}
