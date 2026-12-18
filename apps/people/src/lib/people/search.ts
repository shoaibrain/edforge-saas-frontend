/**
 * URL state for the People pages: a link or a refresh lands on the same
 * filters, the same open person and the same tab. Unknown values are dropped
 * rather than trusted; numbers may arrive as strings.
 */
type Raw = Record<string, unknown>

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : undefined)
const typed = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined)
const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T | undefined => {
  const s = str(v)
  return s && (allowed as readonly string[]).includes(s) ? (s as T) : undefined
}
const isoDay = (v: unknown): string | undefined => {
  const s = str(v)
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : undefined
}
/** A phone list's filters, one parameter (`encodeFilters`); the list reads only what its sheet offers. */
const filterParam = (v: unknown): string | undefined => {
  const s = str(v)
  return s && s.length <= 500 ? s : undefined
}
/**
 * The Staff directory's address (P3): the search, the preset (`show`), the
 * department (`dept`), the sort, the open row and the view. Links written
 * before the directory (`chip`, `flag`, `job`, `login`, `page`, `filters`)
 * are dropped, so they open on everyone.
 */
export interface StaffSearch {
  q?: string
  show?: string
  dept?: string
  sort?: string
  sel?: string
  view?: 'list' | 'cards'
}

export function validateStaffSearch(raw: Raw): StaffSearch {
  return {
    q: typed(raw.q),
    show: str(raw.show),
    dept: str(raw.dept),
    sort: str(raw.sort),
    sel: str(raw.sel),
    view: oneOf(raw.view, ['list', 'cards'] as const),
  }
}

export const PROFILE_TABS = ['overview', 'work', 'leave', 'records', 'access', 'history'] as const
export type ProfileTab = (typeof PROFILE_TABS)[number]

/** The profile's tabs at every width; history lives in Sign-in. The URL keeps `history` so old links still open. */
export const SHOWN_TABS = ['overview', 'work', 'leave', 'records', 'access'] as const
export type ShownTab = (typeof SHOWN_TABS)[number]
export const SHOWN_GROUP: Record<ProfileTab, ShownTab> = { overview: 'overview', work: 'work', leave: 'leave', records: 'records', access: 'access', history: 'access' }
/** Leave, records and sign-in: a colleague who is not a lead sees none of them, and is not told they exist (D-19). */
export const PRIVATE_TABS: readonly ShownTab[] = ['leave', 'records', 'access']

export interface ProfileSearch {
  tab?: ProfileTab
}

/** Edit staff (`/staff/$staffId/edit?from=`): the profile tab Edit was opened from. */
export interface StaffEditSearch {
  from?: ProfileTab
}

export function validateStaffEditSearch(raw: Raw): StaffEditSearch {
  return { from: oneOf(raw.from, PROFILE_TABS) }
}

/** Old `?tab=` values and the tab they now live in, so existing links keep working. */
const LEGACY_TABS: Record<string, ProfileTab> = { profile: 'overview', assignments: 'work', credentials: 'records', trainings: 'records', 'employment-history': 'history', security: 'access' }

export function validateProfileSearch(raw: Raw): ProfileSearch {
  const legacy = str(raw.tab)
  return { tab: oneOf(raw.tab, PROFILE_TABS) ?? (legacy ? LEGACY_TABS[legacy] : undefined) }
}

/**
 * The Leave board's address (P6): Month or List (`view`, Month by default on
 * iPad and desktop; a phone has the list only), the month (any day in it),
 * the preset (`show`), Type and Department, the search, the sort and the open
 * request (`sel`). Record leave opens with `rec`, for `who` on `day`.
 */
export interface LeaveSearch {
  view?: 'month' | 'list' | 'cards'
  month?: string
  show?: string
  type?: string
  dept?: string
  q?: string
  sort?: string
  sel?: string
  rec?: true
  who?: string
  day?: string
}

export function validateLeaveSearch(raw: Raw): LeaveSearch {
  return {
    view: oneOf(raw.view, ['month', 'list', 'cards'] as const),
    month: isoDay(raw.month),
    show: str(raw.show),
    type: str(raw.type),
    dept: str(raw.dept),
    q: typed(raw.q),
    sort: str(raw.sort),
    sel: str(raw.sel),
    rec: raw.rec === true || raw.rec === 'true' || raw.rec === '1' ? true : undefined,
    who: str(raw.who),
    day: isoDay(raw.day),
  }
}

export interface AttendanceSearch {
  date?: string
  q?: string
  /**
   * Marking the day on a phone (#756 D6): the register, a task screen that
   * hides the dock. Without it, upright, the day list is a People place.
   */
  mode?: 'mark'
  /** The phone day list's filters. */
  filters?: string
}

export function validateAttendanceSearch(raw: Raw): AttendanceSearch {
  return { date: isoDay(raw.date), q: typed(raw.q), mode: oneOf(raw.mode, ['mark'] as const), filters: filterParam(raw.filters) }
}
