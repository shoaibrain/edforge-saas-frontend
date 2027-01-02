/**
 * What the Staff directory shows about each person (P3, the table sheet
 * "Staff directory"): today's word from the staff attendance or leave, when
 * they were last seen on EdForge, their classes and department, the presets
 * that count them and the search that finds them.
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import type { PresenceSummaryItem } from '@edforge/ui'
import { isPresenceOnline } from '@edforge/ui'
import { addIsoDays, schoolDayOf } from '@edforge/date-utils'
import { cantSignIn } from '@edforge/types'
import { isTaken, workingDaysOff } from './leave'
import type { RegisterLine } from './attendance'
import type { PersonRow } from './roster'
import type { SectionLite } from './types'
import type { DayPlace } from './staff-day'

/** Today in a word, for a leader. `plain` hands the row to the roster's own Today (no staff attendance here). */
export type DayWord =
  | { kind: 'in' }
  | { kind: 'late'; at?: string }
  | { kind: 'half'; at?: string }
  | { kind: 'absent' }
  | { kind: 'leave' }
  | { kind: 'unmarked' }
  | { kind: 'plain' }

export function dayWordOf(line: RegisterLine | undefined, attendanceOn: boolean): DayWord {
  if (!attendanceOn || !line) return { kind: 'plain' }
  if (!line.saved) return line.leave ? { kind: 'leave' } : { kind: 'unmarked' }
  switch (line.status) {
    case 'present':
      return { kind: 'in' }
    case 'late':
      return { kind: 'late', at: line.checkIn }
    case 'half_day':
      return { kind: 'half', at: line.checkIn }
    case 'absent':
      return { kind: 'absent' }
    case 'on_leave':
      return { kind: 'leave' }
  }
}

export const CANT_SIGN_IN_PRESET = 'cantSignIn'
/** Everyone who isn't in (away and not in yet): the Today card's See all, with no preset button of its own. */
export const NOT_IN_PRESET = 'notIn'
export type StaffPreset = 'in' | 'leave' | 'unmarked' | typeof CANT_SIGN_IN_PRESET | typeof NOT_IN_PRESET

/** Whether a row is in a preset. The day presets read the one day place (staff-day.ts), so they add up to All. */
export function inPreset(row: PersonRow, place: DayPlace, preset: StaffPreset): boolean {
  switch (preset) {
    case 'in':
      return place === 'in'
    case 'leave':
      return place === 'away'
    case 'unmarked':
      return place === 'unmarked'
    case 'notIn':
      return place !== 'in'
    case 'cantSignIn':
      return cantSignIn(row.login)
  }
}

/** Counts by preset value, `''` for All, over the rows the list holds. */
export function presetCounts(rows: readonly PersonRow[], placeOf: (row: PersonRow) => DayPlace, presets: readonly StaffPreset[]): Record<string, number> {
  const out: Record<string, number> = { '': rows.length }
  for (const p of presets) out[p] = rows.filter((r) => inPreset(r, placeOf(r), p)).length
  return out
}

/** The school's departments as staff records name them, by name; empty when nobody has one. */
export function departmentsOf(rows: readonly PersonRow[]): Array<{ value: string; label: string }> {
  const byValue = new Map<string, string>()
  for (const r of rows) {
    const name = r.staff.departmentName?.trim()
    if (name) byValue.set(r.staff.departmentId ?? name, name)
  }
  return [...byValue].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))
}

export const inDepartment = (row: PersonRow, value: string): boolean => (row.staff.departmentId ?? row.staff.departmentName?.trim()) === value

/** A class as people say it: "9 A", else its course. */
export const classLabelOf = (c: SectionLite): string => [c.gradeLevel, c.sectionIdentifier ?? c.sectionNumber].filter(Boolean).join(' ') || c.courseName || ''

const GENERIC_JOBS = new Set(['admin_staff', 'support_staff'])

/** The job in the school's words: the role, then the title unless the title already starts with it ("Teacher · Mathematics"). */
export function jobWords(role: string, title: string | undefined, job?: string): string {
  const t = title?.trim()
  if (!t) return role
  // The title is the whole line when it already says the role, or the role is only a bucket.
  return GENERIC_JOBS.has(job ?? '') || t.toLowerCase().includes(role.toLowerCase()) ? t : `${role} · ${t}`
}

/** "9 A, 10 B": each class once, in the order taught. */
export function classesOf(row: Pick<PersonRow, 'teaching'>): string[] {
  return [...new Set(row.teaching.classrooms.map(classLabelOf).filter(Boolean))]
}

/** Name, job (the school's word and the title) or class. */
export function matchesSearch(row: PersonRow, q: string | undefined, job: string): boolean {
  const text = q?.trim().toLowerCase()
  if (!text) return true
  return [row.name, job, row.staff.title, ...classesOf(row)].some((v) => v?.toLowerCase().includes(text))
}

/** A mobile number as leaders see it in a list: "(970) •••-0118" for a US number, "986•• ••• 118" otherwise. */
export function maskMobile(phone: string | undefined): string | undefined {
  const d = phone?.replace(/\D/g, '') ?? ''
  if (d.length < 7) return undefined
  // North America: ten digits from 2–9, or written with its +1. A ten-digit mobile elsewhere (98…) is told apart by how it was written.
  const us = /^\s*(\+1|\(\d{3}\)|\d{3}-\d{3}-)/.test(phone!) ? d.slice(-10) : undefined
  if (us?.length === 10) return `(${us.slice(0, 3)}) •••-${us.slice(-4)}`
  return `${d.slice(0, 3)}•• ••• ${d.slice(-3)}`
}

/**
 * When a leader last saw someone on EdForge (D-19), from the presence read
 * (`lastSeenAt` only: the server keeps no sessions, so there is no "since").
 * Without a time it falls back to the band, then to the login.
 */
export type LastSeen =
  | { kind: 'now' }
  | { kind: 'wasOn'; at: string }
  | { kind: 'minutes'; n: number }
  | { kind: 'hour' }
  | { kind: 'morning'; at: string }
  | { kind: 'today'; at: string }
  | { kind: 'night'; at: string }
  | { kind: 'yesterday'; at: string }
  | { kind: 'since'; day: string }
  | { kind: 'band'; band: 'today' | 'week' | 'older' }
  | { kind: 'noLogin' }
  | { kind: 'invited' }
  | { kind: 'off' }
  | { kind: 'notYet' }

function hourIn(at: Date, timeZone: string | undefined): number {
  const read = (zone: string | undefined) => Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: zone }).format(at)) % 24
  try {
    return read(timeZone)
  } catch {
    return read(undefined)
  }
}

function seenFromTime(item: PresenceSummaryItem | undefined, now: number, timeZone: string | undefined): LastSeen | null {
  const seen = item?.lastSeenAt && !item.coarse ? new Date(item.lastSeenAt) : null
  if (!item || !seen || Number.isNaN(seen.getTime())) return null
  if (isPresenceOnline(item.lastSeenAt, now)) return { kind: 'now' }
  const minutes = Math.floor((now - seen.getTime()) / 60_000)
  if (minutes < 60) return { kind: 'minutes', n: Math.max(1, minutes) }
  if (minutes < 120) return { kind: 'hour' }
  const at = item.lastSeenAt!
  const day = schoolDayOf(seen, timeZone)
  const today = schoolDayOf(new Date(now), timeZone)
  if (day && today && day === today) return hourIn(seen, timeZone) < 12 ? { kind: 'morning', at } : { kind: 'today', at }
  if (day && today && day === addIsoDays(today, -1)) return hourIn(seen, timeZone) >= 21 ? { kind: 'night', at } : { kind: 'yesterday', at }
  return day ? { kind: 'since', day } : null
}

export function lastSeenOf(input: { item?: PresenceSummaryItem; row: Pick<PersonRow, 'login' | 'staff'>; now: number; timeZone?: string }): LastSeen {
  const { item, row, now, timeZone } = input
  const timed = seenFromTime(item, now, timeZone)
  if (timed) return timed
  if (item?.band && item.band !== 'never') return { kind: 'band', band: item.band }
  if (row.login === 'disabled') return { kind: 'off' }
  if (!row.staff.userId || row.login === 'none') return { kind: 'noLogin' }
  if (row.login === 'invited') return { kind: 'invited' }
  return { kind: 'notYet' }
}

/**
 * Presence for a colleague (R-64): the same green ring and a plain word, never
 * a clock time, a date, attendance or login state. Someone the server left out
 * of the read (hidden themselves) has no word at all.
 */
export type ActiveWord = 'now' | 'earlier' | 'yesterday' | 'notRecently' | 'notOn'

export function activeWordOf(item: PresenceSummaryItem | undefined, now: number, timeZone?: string): ActiveWord | undefined {
  if (!item) return undefined
  const seen = seenFromTime(item, now, timeZone)
  switch (seen?.kind) {
    case 'now':
      return 'now'
    case 'minutes':
    case 'hour':
    case 'morning':
    case 'today':
      return 'earlier'
    case 'night':
    case 'yesterday':
      return 'yesterday'
    case 'since':
      return 'notRecently'
  }
  switch (item.band) {
    case 'today':
      return 'earlier'
    case 'week':
    case 'older':
      return 'notRecently'
    default:
      return 'notOn'
  }
}

/** The leave a person took this school year, and what is approved ahead. Never an allowance: the school keeps no leave policy. */
export function leaveThisYear(
  leave: readonly LeaveRequestResponseDto[],
  ctx: { from: string; to: string; today: string; schoolDays: readonly number[] },
): { taken: number; ahead: number } {
  let taken = 0
  let ahead = 0
  for (const l of leave) {
    if (!isTaken(l.status)) continue
    const past = workingDaysOff(l, ctx.schoolDays, ctx.from, ctx.today)
    taken += past
    ahead += workingDaysOff(l, ctx.schoolDays, addIsoDays(ctx.today, 1), ctx.to)
  }
  return { taken, ahead }
}

/**
 * The calendar year in which the school year someone joined began, for a school year that runs over two of
 * them; a summer hire, after it ends, joined for the next one. Undefined for any other school year.
 */
export function joinedSchoolYear(hired: string, year: { startDate?: string; endDate?: string } | null | undefined): number | undefined {
  if (!year?.startDate || !year.endDate || year.endDate.slice(0, 4) <= year.startDate.slice(0, 4)) return undefined
  return Number(hired.slice(0, 4)) - (hired.slice(5, 7) <= year.endDate.slice(5, 7) ? 1 : 0)
}
