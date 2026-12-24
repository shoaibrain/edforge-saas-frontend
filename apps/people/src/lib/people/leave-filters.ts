/**
 * The Leave phone list's filter groups, in the shape `list-filters.ts` describes.
 *
 * Links written before the data view (`f`, `type` and `job`) open on the same
 * rows where a group says the same thing, each as a chip, so nothing narrows
 * or widens the list without one.
 */
import type { FilterGroup, FilterValue } from '@edforge/ui'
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
