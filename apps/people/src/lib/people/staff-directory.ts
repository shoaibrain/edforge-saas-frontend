/**
 * What the Staff directory shows about each person (P3, the table sheet
 * "Staff directory"): today's word from the staff attendance or leave, when
 * they were last seen on EdForge, their classes and department, the presets
 * that count them and the search that finds them.
 */
import type { LeaveRequestResponseDto, StaffEmergencyContact } from '@aibrains/shared-types'
import type { PresenceSummaryItem } from '@edforge/ui'
import { isPresenceOnline } from '@edforge/ui'
import { addIsoDays, bsOf, schoolDayOf } from '@edforge/date-utils'
import { cantSignIn } from '@edforge/types'
import { isTaken, workingDaysOff } from './leave'
import type { RegisterLine } from './attendance'
import type { PersonRow } from './roster'
import type { SectionLite } from './types'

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

export const STAFF_PRESETS = ['in', 'leave', 'unmarked'] as const
export const CANT_SIGN_IN_PRESET = 'cantSignIn'
export type StaffPreset = (typeof STAFF_PRESETS)[number] | typeof CANT_SIGN_IN_PRESET

export function inPreset(row: PersonRow, word: DayWord, preset: StaffPreset): boolean {
  const away = row.today.kind === 'leave' || row.today.kind === 'long'
  switch (preset) {
    case 'in':
      return word.kind === 'plain' ? row.today.kind === 'working' : word.kind === 'in' || word.kind === 'late' || word.kind === 'half'
    case 'leave':
      return word.kind === 'plain' ? away : word.kind === 'leave'
    case 'unmarked':
      return word.kind === 'unmarked'
    case 'cantSignIn':
      return cantSignIn(row.login)
  }
}

/** Counts by preset value, `''` for All, over the rows the list holds. */
export function presetCounts(rows: readonly PersonRow[], wordOf: (row: PersonRow) => DayWord, presets: readonly StaffPreset[]): Record<string, number> {
  const out: Record<string, number> = { '': rows.length }
  for (const p of presets) out[p] = rows.filter((r) => inPreset(r, wordOf(r), p)).length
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

/** "9 A": a class by its grade and section, else its course. */
export const classOf = (c: SectionLite): string => [c.gradeLevel, c.sectionIdentifier ?? c.sectionNumber].filter(Boolean).join(' ') || c.courseName || ''

/** The job in the school's words: the role, then the title unless the title already starts with it ("Teacher · Mathematics"). */
export function jobWords(role: string, title: string | undefined): string {
  const t = title?.trim()
  return t?.toLowerCase().startsWith(role.toLowerCase()) ? t : [role, t].filter(Boolean).join(' · ')
}

/** The job in the school's words: the role, then the title unless the title already starts with it ("Teacher · Mathematics"). */
export function jobWords(role: string, title: string | undefined): string {
  const t = title?.trim()
  return t?.toLowerCase().startsWith(role.toLowerCase()) ? t : [role, t].filter(Boolean).join(' · ')
}

/** "9 A, 10 B": each class once, in the order taught. */
export function classesOf(row: Pick<PersonRow, 'teaching'>): string[] {
  return [...new Set(row.teaching.classrooms.map(classOf).filter(Boolean))]
}

/** Name, job (the school's word and the title) or class. */
export function matchesSearch(row: PersonRow, q: string | undefined, job: string): boolean {
  const text = q?.trim().toLowerCase()
  if (!text) return true
  return [row.name, job, row.staff.title, ...classesOf(row)].some((v) => v?.toLowerCase().includes(text))
}

/** The emergency contacts the backend keeps with the record (createStaffSchema); the response schema does not list them yet. */
export const emergencyContactsOf = (staff: object): StaffEmergencyContact[] => (staff as { emergencyContacts?: StaffEmergencyContact[] }).emergencyContacts ?? []

/** A mobile number as leaders see it in a list: "986•• ••• 118". */
export function maskMobile(phone: string | undefined): string | undefined {
  const all = phone?.replace(/\D/g, '') ?? ''
  const d = all.length > 10 && all.startsWith('977') ? all.slice(3) : all
  if (d.length < 7) return undefined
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
  if (!row.staff.userId || row.login === 'none' || row.login === 'invited') return { kind: 'noLogin' }
  return { kind: 'notYet' }
}

/** The year someone joined, in the school's calendar, and the whole years since: "2076 · 7 years". */
export function hereSince(hired: string, today: string, calendar: string | undefined): { year: number; years: number } {
  return { year: yearIn(hired, calendar), years: Math.floor((Date.parse(today) - Date.parse(hired)) / (365.25 * 86_400_000)) }
}

export function yearIn(day: string, calendar: string | undefined): number {
  return (calendar === 'bikram_sambat' ? bsOf(day.slice(0, 10))?.year : undefined) ?? Number(day.slice(0, 4))
}

interface LeaveTypeTaken {
  type: string
  days: number
  /** The requests behind the days, earliest first. */
  spans: Array<{ start: string; end: string }>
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

/** The leave a person took this school year, by type, and what is approved ahead. Never an allowance: the school keeps no leave policy. */
export function leaveThisYear(
  leave: readonly LeaveRequestResponseDto[],
  ctx: { from: string; to: string; today: string; schoolDays: readonly number[] },
): { taken: number; byType: LeaveTypeTaken[]; ahead: number } {
  const byType = new Map<string, LeaveTypeTaken>()
  let taken = 0
  let ahead = 0
  for (const l of [...leave].sort((a, b) => a.startDate.localeCompare(b.startDate))) {
    if (!isTaken(l.status)) continue
    const past = workingDaysOff(l, ctx.schoolDays, ctx.from, ctx.today)
    if (past > 0) {
      taken += past
      const entry = byType.get(l.leaveType) ?? { type: l.leaveType, days: 0, spans: [] }
      entry.days += past
      entry.spans.push({ start: l.startDate.slice(0, 10), end: l.endDate.slice(0, 10) })
      byType.set(l.leaveType, entry)
    }
    ahead += workingDaysOff(l, ctx.schoolDays, addIsoDays(ctx.today, 1), ctx.to)
  }
  return { taken, byType: [...byType.values()].sort((a, b) => b.days - a.days), ahead }
}
