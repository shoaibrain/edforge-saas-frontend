/**
 * URL state for the People pages: a link or a refresh lands on the same
 * filters, the same open person and the same tab. Unknown values are dropped
 * rather than trusted; numbers may arrive as strings.
 */
import { CHIPS, FLAGS, type StaffChip, type StaffFlag, type StaffSort } from './roster'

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
export const STAFF_SORTS = ['look', 'name', 'ready', 'joined'] as const satisfies readonly StaffSort[]
export const LOGIN_FILTERS = ['active', 'invited', 'none', 'disabled'] as const

export interface StaffSearch {
  q?: string
  /** Absent = On staff. */
  chip?: StaffChip
  flag?: StaffFlag
  job?: string
  login?: (typeof LOGIN_FILTERS)[number]
  sort?: StaffSort
  view?: 'cards'
  sel?: string
  /** The list's page, 1-based; absent = 1 (#790 S6-06). */
  page?: number
  /** Rows a page: 25 (absent), 50 or 100. */
  size?: number
  /** The phone list's filters. */
  filters?: string
}

/** A page number above 1, or undefined (page 1 stays out of the URL). */
export const pageParam = (v: unknown): number | undefined => {
  const n = Number(str(v))
  return Number.isInteger(n) && n > 1 ? n : undefined
}
/** 50 or 100 rows a page; 25, the default, stays out of the URL. */
export const sizeParam = (v: unknown): number | undefined => {
  const n = Number(str(v))
  return n === 50 || n === 100 ? n : undefined
}

export function validateStaffSearch(raw: Raw): StaffSearch {
  return {
    q: typed(raw.q),
    chip: oneOf(raw.chip, CHIPS),
    flag: oneOf(raw.flag, FLAGS),
    job: str(raw.job),
    login: oneOf(raw.login, LOGIN_FILTERS),
    sort: oneOf(raw.sort, STAFF_SORTS),
    view: oneOf(raw.view, ['cards'] as const),
    sel: str(raw.sel),
    page: pageParam(raw.page),
    size: sizeParam(raw.size),
    filters: filterParam(raw.filters),
  }
}

export const PROFILE_TABS = ['overview', 'work', 'leave', 'records', 'access', 'history'] as const
export type ProfileTab = (typeof PROFILE_TABS)[number]

/** The person's page on a desktop shows four tabs: leave joins records, and history joins access. The URL keeps all six values so links and the phone pages still work. */
export const DESKTOP_TABS = ['overview', 'work', 'records', 'access'] as const
export type DesktopTab = (typeof DESKTOP_TABS)[number]
export const DESKTOP_GROUP: Record<ProfileTab, DesktopTab> = { overview: 'overview', work: 'work', leave: 'records', records: 'records', access: 'access', history: 'access' }
/** The profile's confidential tabs (leave, records, sign-in and history): a colleague who is not a lead sees neither (16 Dec). */
export const PRIVATE_TABS: readonly DesktopTab[] = ['records', 'access']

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

/** Leave board filters, one at a time; absent = Waiting. */
export const LEAVE_FILTERS = ['wait', 'away', 'ok', 'no', 'back', 'all'] as const
export type LeaveFilter = (typeof LEAVE_FILTERS)[number]

export interface LeaveSearch {
  f?: LeaveFilter
  /** A day of the month strip, YYYY-MM-DD. */
  day?: string
  /** The month shown: any day in it, YYYY-MM-DD; absent = this month. */
  month?: string
  sel?: string
  /** Record leave is open in the quick-look slot. */
  rec?: true
  /** The staff ID Record leave opens with (from a profile). */
  who?: string
  q?: string
  type?: string
  job?: string
  sort?: 'asked' | 'name'
  /** The list's page, 1-based; absent = 1. */
  page?: number
  /** Rows a page: 25 (absent), 50 or 100. */
  size?: number
  /** The phone list's filters. */
  filters?: string
}

export function validateLeaveSearch(raw: Raw): LeaveSearch {
  return {
    f: oneOf(raw.f, LEAVE_FILTERS),
    day: isoDay(raw.day),
    month: isoDay(raw.month),
    sel: str(raw.sel),
    rec: raw.rec === true || raw.rec === 'true' || raw.rec === '1' ? true : undefined,
    who: str(raw.who),
    q: typed(raw.q),
    type: str(raw.type),
    job: str(raw.job),
    sort: oneOf(raw.sort, ['asked', 'name'] as const),
    page: pageParam(raw.page),
    size: sizeParam(raw.size),
    filters: filterParam(raw.filters),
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
