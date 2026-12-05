/**
 * The filter groups of the People phone lists (#756 §6.5, P4 #762). One
 * declaration per list feeds the sheet, the chips, the rows and the live
 * count, so "Show N results" is what the list then shows. OR within a group,
 * AND across groups (`applyFilters`). Both lists filter rows already loaded.
 *
 * Links written before the data view (`flag`, `login`, `job` on Staff; `f`,
 * `type` and `job` on Leave) open on the same rows where a group says the
 * same thing, each as a chip, so nothing narrows or widens the list without
 * one. Staff's `chip` has no option on the phone: the list drops it from the
 * address rather than keep a narrowing it does not show.
 */
import type { FilterGroup, FilterValue } from '@edforge/ui'
import { dayStatusOf, type RegisterLine } from './attendance'
import { familyOf } from './jobs'
import { offeredLeaveTypes, leaveTypeKey } from './leave'
import type { LeaveRow } from './leave-board'
import { filterRoster, hasFlag, type PersonRow } from './roster'
import type { LeaveSearch, StaffSearch } from './search'

type T = (key: string, options?: Record<string, unknown>) => string

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

/** Can't sign in yet: no sign-in, invited and not signed in, or sign-in turned off. */
export const cantSignIn = (r: Pick<PersonRow, 'login'>) => r.login === 'none' || r.login === 'invited' || r.login === 'disabled'
const ROLE_FAMILY = { teachers: 'teaching', office: 'office' } as const
/** The flags a lead can filter by that no other group covers (the sign-in flags are Sign-in). */
const NEEDS = ['noroom', 'nophone'] as const

/** Left, and the sign-in still works: the People overview's most urgent row. */
const leftWithLogin = (r: Pick<PersonRow, 'flags'>) => hasFlag(r, 'leftlogin')

/**
 * Sign-in (Can't sign in yet, Signed in) · Role (Teachers, Office); a lead also
 * gets Needs (Teachers without a classroom, No phone number), so the People
 * overview's "Needs you" rows still land on a list with a chip. Each option
 * is offered only when some row has it.
 *
 * A lead's Sign-in also offers "Left, but can still sign in" while anyone
 * in `everyone` (the whole roster) is in that state: the one option that
 * widens the list past who is on staff (`staffScope`), so its chip says so.
 */
export function staffGroups(t: T, rows: readonly PersonRow[], lead: boolean, everyone: readonly PersonRow[] = rows): FilterGroup<PersonRow>[] {
  const known = rows.some((r) => r.login !== 'unknown')
  const left = lead && everyone.some(leftWithLogin)
  return [
    {
      id: 'signin',
      label: t('phoneLists.staff.signIn'),
      options: [
        ...(known
          ? [
              { value: 'cant', label: t('phoneLists.staff.cantSignIn') },
              { value: 'signed', label: t('phoneLists.staff.signedIn') },
            ]
          : []),
        ...(left ? [{ value: 'left', label: t('staffList.phone.flag.leftlogin') }] : []),
      ],
      match: (r, o) => (o === 'cant' ? cantSignIn(r) : o === 'left' ? leftWithLogin(r) : r.login === 'active'),
    },
    {
      id: 'role',
      label: t('phoneLists.staff.role'),
      options: (['teachers', 'office'] as const)
        .filter((o) => rows.some((r) => familyOf(r.staff.role) === ROLE_FAMILY[o]))
        .map((o) => ({ value: o, label: t(`phoneLists.staff.${o}`) })),
      match: (r, o) => familyOf(r.staff.role) === ROLE_FAMILY[o as keyof typeof ROLE_FAMILY],
    },
    {
      id: 'needs',
      label: t('phoneLists.staff.needs'),
      options: lead ? NEEDS.filter((f) => rows.some((r) => r.flags.includes(f))).map((f) => ({ value: f, label: t(`staffList.phone.flag.${f}`) })) : [],
      match: (r, f) => r.flags.includes(f as (typeof NEEDS)[number]),
    },
  ]
}

/**
 * Who the Staff list looks through: everyone on staff, plus the people who
 * left with a sign-in still on while a lead has that option chosen. A search
 * looks through everyone, as on desktop. By name.
 */
export function staffScope(all: readonly PersonRow[], q: string | undefined, value: Readonly<FilterValue>, lead: boolean): PersonRow[] {
  const text = q?.trim()
  if (text) return filterRoster(all, { text, sort: 'name' })
  const left = lead && (value.signin ?? []).includes('left')
  return all.filter((r) => r.onStaff || (left && leftWithLogin(r))).sort((a, b) => a.name.localeCompare(b.name))
}

/** The phone's filters, or what an older link asks for (a flag, a sign-in state, a job). */
export function staffFilters(search: StaffSearch, decoded: FilterValue): FilterValue {
  if (search.filters) return decoded
  const out: FilterValue = {}
  const login = search.login ?? (search.flag === 'nologin' ? 'none' : search.flag === 'invited' ? 'invited' : undefined)
  if (login) out.signin = [login === 'active' ? 'signed' : 'cant']
  if (search.flag === 'leftlogin') out.signin = ['left']
  if (search.flag === 'noroom' || search.flag === 'nophone') out.needs = [search.flag]
  const family = search.job ? familyOf(search.job) : undefined
  if (family === 'teaching') out.role = ['teachers']
  if (family === 'office') out.role = ['office']
  return out
}

/** Writing the phone's filters clears the older parameters they replace. */
export const STAFF_LEGACY_CLEARED = { flag: undefined, login: undefined, job: undefined, chip: undefined } as const

// ---------------------------------------------------------------------------
// Leave
// ---------------------------------------------------------------------------

/** Coming up: approved or asked for, starting after today. */
const comingUp = (r: LeaveRow, today: string) => (r.state === 'ok' || r.state === 'wait') && r.leave.startDate.slice(0, 10) > today

/**
 * When (Away today, Coming up) · Type (the types in the month, in the school's
 * order, as the school names them) · Role (Teachers, Office, as on Staff, from
 * the roster's job for each request; each offered when some request has it),
 * so an older `job=` link keeps its narrowing as a chip.
 */
export function leaveGroups(
  t: T,
  rows: readonly LeaveRow[],
  args: { today: string; archetype: string | null; jobOf?: (staffId: string) => string | undefined },
): FilterGroup<LeaveRow>[] {
  const order = offeredLeaveTypes(args.archetype) as string[]
  const rank = (type: string) => (order.includes(type) ? order.indexOf(type) : order.length)
  const types = [...new Set(rows.map((r) => r.leave.leaveType as string))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  const family = (r: LeaveRow) => {
    const job = args.jobOf?.(r.leave.staffId)
    return job ? familyOf(job) : undefined
  }
  const roles = (['teachers', 'office'] as const).filter((o) => rows.some((r) => family(r) === ROLE_FAMILY[o]))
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
      options: types.length > 1 ? types.map((type) => ({ value: type, label: t(leaveTypeKey(type, args.archetype)) })) : [],
      match: (r, type) => r.leave.leaveType === type,
    },
    {
      id: 'role',
      label: t('phoneLists.staff.role'),
      options: roles.map((o) => ({ value: o, label: t(`phoneLists.staff.${o}`) })),
      match: (r, o) => family(r) === ROLE_FAMILY[o as keyof typeof ROLE_FAMILY],
    },
  ]
}

/** The phone's filters, or what an older link asks for (Away now, a type, a job). */
export function leaveFilters(search: LeaveSearch, decoded: FilterValue): FilterValue {
  if (search.filters) return decoded
  const family = search.job ? familyOf(search.job) : undefined
  return {
    ...(search.f === 'away' ? { when: ['away'] } : {}),
    ...(search.type ? { type: [search.type] } : {}),
    ...(family === 'teaching' ? { role: ['teachers'] } : family === 'office' ? { role: ['office'] } : {}),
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
