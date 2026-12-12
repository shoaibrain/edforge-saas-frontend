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

export const LENS_LAYERS: Record<CalendarLens, readonly LayerId[]> = {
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
