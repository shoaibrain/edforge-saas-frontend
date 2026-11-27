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
export const PAGE_SIZES = [25, 50, 100] as const
export type PageSize = (typeof PAGE_SIZES)[number]
const pageNo = (v: unknown): number | undefined => {
  const n = Number(str(v))
  return Number.isInteger(n) && n > 1 ? n : undefined
}
const pageSize = (v: unknown): PageSize | undefined => {
  const n = Number(str(v))
  return (PAGE_SIZES as readonly number[]).includes(n) ? (n as PageSize) : undefined
}

export const STAFF_SORTS = ['name', 'ready', 'joined'] as const satisfies readonly StaffSort[]

export interface StaffSearch {
  q?: string
  /** Absent = On staff. */
  chip?: StaffChip
  flag?: StaffFlag
  job?: string
  sort?: StaffSort
  sel?: string
  page?: number
  size?: PageSize
}

export function validateStaffSearch(raw: Raw): StaffSearch {
  return {
    q: typed(raw.q),
    chip: oneOf(raw.chip, CHIPS),
    flag: oneOf(raw.flag, FLAGS),
    job: str(raw.job),
    sort: oneOf(raw.sort, STAFF_SORTS),
    sel: str(raw.sel),
    page: pageNo(raw.page),
    size: pageSize(raw.size),
  }
}

/** A change to what is listed goes back to page 1. */
export function withPageReset<T extends { page?: number }>(patch: Partial<T>): Partial<T> {
  return 'page' in patch ? patch : { ...patch, page: undefined }
}

export const PROFILE_TABS = ['overview', 'work', 'leave', 'records', 'access', 'history'] as const
export type ProfileTab = (typeof PROFILE_TABS)[number]

export interface ProfileSearch {
  tab?: ProfileTab
}

/** Old `?tab=` values and the tab they now live in, so existing links keep working. */
const LEGACY_TABS: Record<string, ProfileTab> = { profile: 'overview', assignments: 'work', credentials: 'records', trainings: 'records', 'employment-history': 'history', security: 'access' }

export function validateProfileSearch(raw: Raw): ProfileSearch {
  const legacy = str(raw.tab)
  return { tab: oneOf(raw.tab, PROFILE_TABS) ?? (legacy ? LEGACY_TABS[legacy] : undefined) }
}

/** Leave board filters, one at a time; absent = Waiting. */
export const LEAVE_FILTERS = ['wait', 'away', 'ok', 'no', 'exam', 'back', 'all'] as const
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
  q?: string
}

export function validateLeaveSearch(raw: Raw): LeaveSearch {
  return {
    f: oneOf(raw.f, LEAVE_FILTERS),
    day: isoDay(raw.day),
    month: isoDay(raw.month),
    sel: str(raw.sel),
    rec: raw.rec === true || raw.rec === 'true' || raw.rec === '1' ? true : undefined,
    q: typed(raw.q),
  }
}

export interface AttendanceSearch {
  date?: string
  q?: string
}

export function validateAttendanceSearch(raw: Raw): AttendanceSearch {
  return { date: isoDay(raw.date), q: typed(raw.q) }
}

export interface PageSlice<T> {
  rows: T[]
  page: number
  pages: number
  from: number
  to: number
  total: number
}

export function pageOf<T>(rows: readonly T[], page: number | undefined, size: number): PageSlice<T> {
  const total = rows.length
  const pages = Math.max(1, Math.ceil(total / size))
  const at = Math.min(Math.max(1, page ?? 1), pages)
  const start = (at - 1) * size
  const shown = rows.slice(start, start + size)
  return { rows: shown, page: at, pages, from: total ? start + 1 : 0, to: start + shown.length, total }
}
