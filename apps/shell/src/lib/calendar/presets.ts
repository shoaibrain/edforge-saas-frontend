/**
 * What a person sees first on `/calendar` (SET-B12a): the scope follows the
 * job they do, so a teacher opens their day, a principal the week, the office
 * the month, and a student or parent their day. The role lists come from the
 * active school; the server still grants every read, so this is a starting
 * point, never a gate.
 */
import type { SchoolRole } from '@edforge/types'
import type { CalendarPageView } from './search'

export function defaultViewFor(input: { phone: boolean; roles: readonly SchoolRole[]; portalOnly: boolean }): CalendarPageView {
  // The phone keeps its term list first: the accessory starts there, and the other scopes are one tap away.
  if (input.phone) return 'schedule'
  if (input.portalOnly) return 'day'
  if (input.roles.includes('Teacher')) return 'day'
  if (input.roles.includes('Principal') || input.roles.includes('VicePrincipal')) return 'week'
  return 'month'
}
