/**
 * URL state for the People pages: a link or a refresh lands on the same
 * filters, the same open person and the same tab. Unknown values are dropped
 * rather than trusted; numbers may arrive as strings.
 */
import { PROFILE_PAGES, type ProfilePage } from './staff-profile'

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

const PROFILE_TABS = ['overview', 'work', 'leave', 'records', 'access', 'history'] as const
export type ProfileTab = (typeof PROFILE_TABS)[number]

/** The person's page on a desktop shows four tabs: leave joins records, and history joins access. The URL keeps all six values so links and the phone pages still work. */
export const DESKTOP_TABS = ['overview', 'work', 'records', 'access'] as const
export type DesktopTab = (typeof DESKTOP_TABS)[number]
export const DESKTOP_GROUP: Record<ProfileTab, DesktopTab> = { overview: 'overview', work: 'work', leave: 'records', records: 'records', access: 'access', history: 'access' }
/** The profile's confidential tabs (leave, records, sign-in and history): a colleague who is not a lead sees neither (16 Dec). */
export const PRIVATE_TABS: readonly DesktopTab[] = ['records', 'access']

export interface ProfileSearch {
  tab?: ProfileTab
  /** The profile's page one level down (design 2.0.2). */
  state?: ProfilePage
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
  return { tab: oneOf(raw.tab, PROFILE_TABS) ?? (legacy ? LEGACY_TABS[legacy] : undefined), state: oneOf(raw.state, PROFILE_PAGES) }
}

/** Whose leave the Leave page can show, in the order it offers them. */
export const WHOSE_LEAVE = ['staff', 'students', 'mine'] as const
export type WhoseLeave = (typeof WHOSE_LEAVE)[number]

export interface LeaveSearch {
  /** Whose leave; absent = the first the viewer may see. */
  whose?: WhoseLeave
  /** The month shown: any day in it, YYYY-MM-DD; absent = this month. */
  month?: string
  /** The month as a list; absent = the board. */
  view?: 'list'
  /** The department whose leave the month shows; absent = everyone. */
  dept?: string
  /** Record leave is open. */
  rec?: true
  /** The staff ID Record leave opens with (from a profile). */
  who?: string
  /** The day Record leave opens on, YYYY-MM-DD. */
  day?: string
  /** The waiting request that is open, by its leave ID. */
  req?: string
}

export function validateLeaveSearch(raw: Raw): LeaveSearch {
  return {
    whose: oneOf(raw.whose, WHOSE_LEAVE),
    month: isoDay(raw.month),
    view: oneOf(raw.view, ['list'] as const),
    dept: str(raw.dept),
    rec: raw.rec === true || raw.rec === 'true' || raw.rec === '1' ? true : undefined,
    who: str(raw.who),
    day: isoDay(raw.day),
    req: str(raw.req),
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
  /** `month`: who was late or away over a month. `gate`: who tapped in when (the day is `date`). */
  view?: 'month' | 'gate'
  /** Gate times: whose taps; staff when absent. */
  who?: 'students'
  /** Gate times: one class ("8-A"); every class when absent. */
  class?: string
  /** `YYYY-MM-DD`, any day of the month shown; this month when absent. */
  month?: string
  /** The month list's preset: `late` or `absent`. */
  show?: string
}

export function validateAttendanceSearch(raw: Raw): AttendanceSearch {
  return { date: isoDay(raw.date), q: typed(raw.q), mode: oneOf(raw.mode, ['mark'] as const), filters: filterParam(raw.filters), view: oneOf(raw.view, ['month', 'gate'] as const), who: oneOf(raw.who, ['students'] as const), class: typed(raw.class), month: isoDay(raw.month), show: oneOf(raw.show, ['late', 'absent'] as const) }
}
