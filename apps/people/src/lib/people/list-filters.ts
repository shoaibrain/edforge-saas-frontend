/**
 * The filter groups of the People phone day list (#756 §6.5, P4 #762). One
 * declaration per list feeds the sheet, the chips, the rows and the live
 * count, so "Show N results" is what the list then shows. OR within a group,
 * AND across groups (`applyFilters`). It filters rows already loaded.
 */
import type { FilterGroup } from '@edforge/ui'
import { dayStatusOf, type RegisterLine } from './attendance'

type T = (key: string, options?: Record<string, unknown>) => string

// ---------------------------------------------------------------------------
// Staff attendance
// ---------------------------------------------------------------------------

const DAY_STATUSES = ['in', 'notIn', 'leave'] as const

/**
 * Status (In, Not in, On leave) over the day's register, as the day list
 * shows it (`dayStatusOf`): what was saved, and before that only approved
 * full-day leave. Each option is offered only when some line has it, so a day
 * no one has marked offers On leave at most, never In or Not in.
 */
export function attendanceGroups(t: T, lines: readonly RegisterLine[]): FilterGroup<RegisterLine>[] {
  return [
    {
      id: 'status',
      label: t('phoneLists.attendance.status'),
      options: DAY_STATUSES.filter((o) => lines.some((l) => dayStatusOf(l) === o)).map((o) => ({ value: o, label: t(`phoneLists.attendance.${o}`) })),
      match: (l, o) => dayStatusOf(l) === o,
    },
  ]
}
