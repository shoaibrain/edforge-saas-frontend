/**
 * The filter groups of the People phone lists (#756 §6.5, P4 #762). One
 * declaration per list feeds the sheet, the chips, the rows and the live
 * count, so "Show N results" is what the list then shows. OR within a group,
 * AND across groups (`applyFilters`). Both lists filter rows already loaded.
 *
 * Links written before the data view (`f`, `type` and `job` on Leave) open
 * on the same rows where a group says the same thing, each as a chip, so
 * nothing narrows or widens the list without one.
 */
import type { FilterGroup, FilterValue } from '@edforge/ui'
import { dayStatusOf, type RegisterLine } from './attendance'
import { familyOf } from './jobs'
import { offeredLeaveTypes, leaveTypeKey } from './leave'
import type { LeaveRow } from './leave-board'
import type { LeaveSearch } from './search'

type T = (key: string, options?: Record<string, unknown>) => string

/**
 * Role (Teachers, Office): Teachers is the teaching family (teachers and
 * substitutes); Office is everyone else on staff, the school's own word for
 * its non-teaching people: leadership, the office and care (#777 QA 9b).
 */
const ROLES = ['teachers', 'office'] as const
type Role = (typeof ROLES)[number]
const roleOf = (job: string): Role => (familyOf(job) === 'teaching' ? 'teachers' : 'office')

// ---------------------------------------------------------------------------
// Leave
// ---------------------------------------------------------------------------

/** Coming up: approved or asked for, starting after today. */
const comingUp = (r: LeaveRow, today: string) => (r.state === 'ok' || r.state === 'wait') && r.leave.startDate.slice(0, 10) > today

/**
 * When (Away today, Coming up) · Type (the types in the month, in the school's
 * order, as the school names them, and the one an older `type=` link or an
 * applied chip names) · Role (Teachers, Office, as on Staff, from the roster's
 * job for each request).
 *
 * Role is offered for each family someone on staff is in (`staffJobs`, the
 * roster already loaded), not only those with a request this month, so an
 * older `job=` link always keeps its narrowing as a chip, even in a month
 * where that family asked for nothing (#777 QA 14). Without the roster's jobs
 * it falls back to the requests' own.
 */
export function leaveGroups(
  t: T,
  rows: readonly LeaveRow[],
  args: {
    today: string
    archetype: string | null
    jobOf?: (staffId: string) => string | undefined
    staffJobs?: readonly string[]
    chosen?: Readonly<FilterValue>
  },
): FilterGroup<LeaveRow>[] {
  const order = offeredLeaveTypes(args.archetype) as string[]
  const rank = (type: string) => (order.includes(type) ? order.indexOf(type) : order.length)
  const linked = args.chosen?.type
  const types = [...new Set([...rows.map((r) => r.leave.leaveType as string), ...(linked === undefined ? [] : Array.isArray(linked) ? linked : [linked])])].sort(
    (a, b) => rank(a) - rank(b) || a.localeCompare(b),
  )
  const role = (r: LeaveRow) => {
    const job = args.jobOf?.(r.leave.staffId)
    return job ? roleOf(job) : undefined
  }
  const roles = ROLES.filter((o) => (args.staffJobs?.length ? args.staffJobs.some((job) => roleOf(job) === o) : rows.some((r) => role(r) === o)))
  return [
    {
      id: 'when',
      label: t('phoneLists.leave.when'),
      options: [
        { value: 'away', label: t('phoneLists.leave.awayToday') },
        { value: 'coming', label: t('phoneLists.leave.comingUp') },
      ],
      match: (r, o) => (o === 'away' ? r.state === 'away' : comingUp(r, args.today)),
    },
    {
      id: 'type',
      label: t('phoneLists.leave.type'),
      options: types.map((type) => ({ value: type, label: t(leaveTypeKey(type, args.archetype)) })),
      match: (r, type) => r.leave.leaveType === type,
    },
    {
      id: 'role',
      label: t('phoneLists.staff.role'),
      options: roles.map((o) => ({ value: o, label: t(`phoneLists.staff.${o}`) })),
      match: (r, o) => role(r) === o,
    },
  ]
}

/** The phone's filters, or what an older link asks for (Away now, a type, a job). */
export function leaveFilters(search: LeaveSearch, decoded: FilterValue): FilterValue {
  if (search.filters) return decoded
  return {
    ...(search.f === 'away' ? { when: ['away'] } : {}),
    ...(search.type ? { type: [search.type] } : {}),
    ...(search.job ? { role: [roleOf(search.job)] } : {}),
  }
}

/** Writing the phone's filters clears the older parameters they replace. */
export const LEAVE_LEGACY_CLEARED = { f: undefined, type: undefined, job: undefined } as const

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
