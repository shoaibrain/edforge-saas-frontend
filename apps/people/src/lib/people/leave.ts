/**
 * Leave on the People screens: the chart series of each type, the words an
 * archetype uses for it, whether it counts as away, and working days in a
 * range.
 *
 * Leave types are chart series (`--chart-cat-*`), never status colours: red
 * stays for danger (suspended, login off, left but still signs in).
 */
import type { LeaveRequestResponseDto, LeaveStatus, LeaveType } from '@aibrains/shared-types'

export const LEAVE_SERIES = ['sick', 'casual', 'annual', 'long', 'training'] as const
export type LeaveSeries = (typeof LEAVE_SERIES)[number] | 'other'

const SERIES: Record<LeaveType, LeaveSeries> = {
  sick: 'sick',
  personal: 'casual',
  annual: 'annual',
  maternity: 'long',
  paternity: 'long',
  bereavement: 'long',
  family_medical: 'long',
  sabbatical: 'long',
  professional_development: 'training',
  unpaid: 'other',
  jury_duty: 'other',
  military: 'other',
  other: 'other',
}

export function leaveSeries(type: string): LeaveSeries {
  return SERIES[type as LeaveType] ?? 'other'
}

/**
 * The leave types an archetype offers, in the order its schools think of
 * them. PABSON never sees jury duty, military or FMLA. Branch on archetype,
 * never on country.
 */
const OFFERED: Record<string, LeaveType[]> = {
  PABSON: ['personal', 'sick', 'annual', 'maternity', 'paternity', 'bereavement', 'professional_development', 'unpaid'],
}
const GENERIC_OFFERED: LeaveType[] = ['annual', 'sick', 'personal', 'maternity', 'paternity', 'bereavement', 'professional_development', 'family_medical', 'sabbatical', 'unpaid', 'other']

export function offeredLeaveTypes(archetype: string | null | undefined): LeaveType[] {
  return (archetype && OFFERED[archetype]) || GENERIC_OFFERED
}

/** i18n key of a leave type's name (people.json `leaveTypes`); PABSON says Casual for `personal`, Mourning for `bereavement`, Training for PD. */
export function leaveTypeKey(type: string, archetype: string | null | undefined): string {
  const pabson = archetype === 'PABSON' && ['personal', 'bereavement', 'professional_development'].includes(type)
  return pabson ? `leaveTypes.pabson.${type}` : `leaveTypes.${type}`
}

/** Approved leave and leave under way count as away; a request waiting for an answer never does. */
const TAKEN: ReadonlySet<LeaveStatus> = new Set<LeaveStatus>(['approved', 'in_progress', 'completed'])
export function isTaken(status: string): boolean {
  return TAKEN.has(status as LeaveStatus)
}
export function isWaiting(status: string): boolean {
  return status === 'pending'
}

export function isHalfDay(durationType: string | undefined): boolean {
  return durationType === 'half_day_am' || durationType === 'half_day_pm'
}

/** Long leave: maternity, sabbatical or family medical, or any leave of 30 days or more. */
const LONG_TYPES: ReadonlySet<string> = new Set(['maternity', 'sabbatical', 'family_medical'])
export function isLongLeave(leave: { leaveType: string; startDate: string; endDate: string }): boolean {
  return LONG_TYPES.has(leave.leaveType) || dayCount(leave.startDate, leave.endDate) >= 30
}

const DAY_MS = 86_400_000
const ms = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`)

/** Calendar days from `from` to `to`, both counted. */
export function dayCount(from: string, to: string): number {
  return Math.max(0, Math.round((ms(to) - ms(from)) / DAY_MS) + 1)
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(day: string): number {
  return new Date(ms(day)).getUTCDay()
}

export function addDays(day: string, n: number): string {
  return new Date(ms(day) + n * DAY_MS).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

/**
 * Working days a leave takes inside `from`..`to`: days the school is open
 * (`schoolDays`, 0 = Sunday), a half day counting 0.5.
 */
export function workingDaysOff(
  leave: { startDate: string; endDate: string; durationType?: string },
  schoolDays: readonly number[],
  from: string = leave.startDate,
  to: string = leave.endDate,
): number {
  const start = leave.startDate > from ? leave.startDate : from
  const end = leave.endDate < to ? leave.endDate : to
  if (start > end) return 0
  const open = new Set(schoolDays)
  const days = daysBetween(start, end).filter((d) => open.has(weekdayOf(d))).length
  return isHalfDay(leave.durationType) ? Math.min(days, 1) * 0.5 : days
}

export function covers(leave: { startDate: string; endDate: string }, day: string): boolean {
  return leave.startDate.slice(0, 10) <= day && leave.endDate.slice(0, 10) >= day
}

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

/** The school's open days as 0 = Sunday .. 6 = Saturday, whether the API sends numbers (7 for Sunday) or day names. */
export function normalizeSchoolDays(days: ReadonlyArray<number | string> | null | undefined): number[] {
  const out = new Set<number>()
  for (const d of days ?? []) {
    const n = typeof d === 'number' ? d : DAY_NAMES.indexOf(String(d).trim().toLowerCase())
    if (Number.isInteger(n) && n >= 0 && n <= 7) out.add(n % 7)
  }
  return [...out].sort((a, b) => a - b)
}

/** True on the weekly day off, a holiday, or a day the calendar says is not instructional. */
export function isSchoolClosed(
  day: string,
  schoolDays: readonly number[],
  calendar?: { isHoliday?: boolean; isInstructionalDay?: boolean } | null,
): boolean {
  if (!schoolDays.includes(weekdayOf(day))) return true
  return !!calendar && (calendar.isHoliday === true || calendar.isInstructionalDay === false)
}

/** Open days when the school says nothing: Sunday to Friday for PABSON, Monday to Friday otherwise. */
export function defaultSchoolDays(archetype: string | null | undefined): number[] {
  return archetype === 'PABSON' ? [0, 1, 2, 3, 4, 5] : [1, 2, 3, 4, 5]
}

/**
 * The leave a board shows (W2-E3, S3-18): the window around today (the
 * roster's read, shared) and, for a month outside it, that month's read; one
 * entry per request, the month's copy winning. Two reads, never one range
 * spanning both: an old month would stretch it past the server's 400 days.
 */
export function mergeLeaves(window: readonly LeaveRequestResponseDto[] | undefined, month?: readonly LeaveRequestResponseDto[]): LeaveRequestResponseDto[] {
  const byId = new Map((window ?? []).map((l) => [l.leaveId, l]))
  for (const l of month ?? []) byId.set(l.leaveId, l)
  return [...byId.values()]
}

/** Other people's approved or under-way leave overlapping this request, for "Who else is off". */
export function othersOff(leaves: readonly LeaveRequestResponseDto[], leave: Pick<LeaveRequestResponseDto, 'leaveId' | 'staffId' | 'startDate' | 'endDate'>): LeaveRequestResponseDto[] {
  return leaves.filter((o) => o.leaveId !== leave.leaveId && o.staffId !== leave.staffId && isTaken(o.status) && o.startDate <= leave.endDate && o.endDate >= leave.startDate)
}
