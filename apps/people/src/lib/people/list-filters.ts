/**
 * The filter groups of the People phone lists (#756 §6.5, P4 #762). One
 * declaration per list feeds the sheet, the chips, the rows and the live
 * count, so "Show N results" is what the list then shows. OR within a group,
 * AND across groups (`applyFilters`). Both lists filter rows already loaded.
 *
 * Links written before the data view (`flag`, `login`, `job` on Staff; `f`
 * and `type` on Leave) open on the same rows where a group says the same
 * thing, each as a chip, so nothing narrows the list without one.
 */
import type { FilterGroup, FilterValue } from '@edforge/ui'
import { familyOf } from './jobs'
import { offeredLeaveTypes, leaveTypeKey } from './leave'
import type { LeaveRow } from './leave-board'
import type { PersonRow } from './roster'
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

/**
 * Sign-in (Can't sign in yet, Signed in) · Role (Teachers, Office); a lead also
 * gets Needs (Teachers without a classroom, No phone number), so the People
 * overview's "Needs you" rows still land on a list with a chip. Each option
 * is offered only when some row has it.
 */
export function staffGroups(t: T, rows: readonly PersonRow[], lead: boolean): FilterGroup<PersonRow>[] {
  const known = rows.some((r) => r.login !== 'unknown')
  return [
    {
      id: 'signin',
      label: t('phoneLists.staff.signIn'),
      options: known
        ? [
            { value: 'cant', label: t('phoneLists.staff.cantSignIn') },
            { value: 'signed', label: t('phoneLists.staff.signedIn') },
          ]
        : [],
      match: (r, o) => (o === 'cant' ? cantSignIn(r) : r.login === 'active'),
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

/** The phone's filters, or what an older link asks for (a flag, a sign-in state, a job). */
export function staffFilters(search: StaffSearch, decoded: FilterValue): FilterValue {
  if (search.filters) return decoded
  const out: FilterValue = {}
  const login = search.login ?? (search.flag === 'nologin' ? 'none' : search.flag === 'invited' ? 'invited' : undefined)
  if (login) out.signin = [login === 'active' ? 'signed' : 'cant']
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

/** When (Away today, Coming up) · Type (the types in the month, in the school's order, as the school names them). */
export function leaveGroups(t: T, rows: readonly LeaveRow[], args: { today: string; archetype: string | null }): FilterGroup<LeaveRow>[] {
  const order = offeredLeaveTypes(args.archetype) as string[]
  const rank = (type: string) => (order.includes(type) ? order.indexOf(type) : order.length)
  const types = [...new Set(rows.map((r) => r.leave.leaveType as string))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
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
  ]
}

/** The phone's filters, or what an older link asks for (Away now, a type). */
export function leaveFilters(search: LeaveSearch, decoded: FilterValue): FilterValue {
  if (search.filters) return decoded
  return {
    ...(search.f === 'away' ? { when: ['away'] } : {}),
    ...(search.type ? { type: [search.type] } : {}),
  }
}

/** Writing the phone's filters clears the older parameters they replace. */
export const LEAVE_LEGACY_CLEARED = { f: undefined, type: undefined, job: undefined } as const
