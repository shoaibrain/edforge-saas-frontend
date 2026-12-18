/**
 * Staff attendance for one month (P12, the table sheet "Staff attendance
 * this month"): each person's school days as a strip of marks, read from the
 * range read of saved days and approved leave. A day the register was never
 * saved is not assumed in; it stays unmarked.
 */
import type { LeaveRequestResponseDto, StaffAttendanceDayDto } from '@aibrains/shared-types'
import { covers, isTaken, weekdayOf } from './leave'
import type { PersonRow } from './roster'
import type { SchoolMonth } from './month'
import { dayNumber } from './month'

export type DayMark = 'in' | 'late' | 'absent' | 'leave' | 'closed' | 'unmarked'

export interface MonthDay {
  day: string
  num: number
  mark: DayMark
  /** Came in half a day. */
  half?: boolean
  /** The time someone came in, when it was saved. */
  at?: string
  note?: string
  leaveType?: string
}

export interface MonthPerson {
  row: PersonRow
  days: MonthDay[]
  /** Days in, late ones included. */
  inDays: number
  lateDays: number
  absentDays: number
  leaveDays: number
}

/** "Late 3 or more", and the "Often late" word on the phone. */
export const OFTEN_LATE = 3

export const MONTH_PRESETS = ['late', 'absent'] as const
export type MonthPreset = (typeof MONTH_PRESETS)[number]

/** The month's school days: the weekly days open, less holidays and other closures from the school calendar. */
export function openDaysOf(month: SchoolMonth, schoolDays: readonly number[], closures: ReadonlyMap<string, unknown>): ReadonlySet<string> {
  const weekly = new Set(schoolDays)
  return new Set(month.days.filter((d) => weekly.has(weekdayOf(d)) && !closures.has(d)))
}

export function buildAttendanceMonth(input: {
  rows: readonly PersonRow[]
  month: SchoolMonth
  open: ReadonlySet<string>
  saved: readonly StaffAttendanceDayDto[]
  leaves: readonly LeaveRequestResponseDto[]
}): MonthPerson[] {
  const { month } = input
  const byDay = new Map(input.saved.map((d) => [d.date.slice(0, 10), new Map(d.entries.map((e) => [e.staffId, e]))]))
  const taken = input.leaves.filter((l) => isTaken(l.status))
  return input.rows
    .filter((r) => r.onStaff && r.today.kind !== 'suspended')
    .map((row) => {
      const mine = taken.filter((l) => l.staffId === row.id)
      const days = month.days.map<MonthDay>((day) => {
        const base = { day, num: dayNumber(day, month.kind) }
        if (!input.open.has(day)) return { ...base, mark: 'closed' }
        const entry = byDay.get(day)?.get(row.id)
        if (entry) {
          const leaveType = entry.status === 'on_leave' ? mine.find((l) => covers(l, day))?.leaveType : undefined
          switch (entry.status) {
            case 'present':
              return { ...base, mark: 'in', at: entry.checkIn }
            case 'late':
              return { ...base, mark: 'late', at: entry.checkIn }
            case 'half_day':
              return { ...base, mark: 'in', half: true, at: entry.checkIn }
            case 'absent':
              return { ...base, mark: 'absent', note: entry.note }
            case 'on_leave':
              return { ...base, mark: 'leave', leaveType }
          }
        }
        const leave = mine.find((l) => covers(l, day))
        if (leave) return { ...base, mark: 'leave', leaveType: leave.leaveType }
        return { ...base, mark: 'unmarked' }
      })
      const count = (...marks: DayMark[]) => days.filter((d) => marks.includes(d.mark)).length
      return { row, days, inDays: count('in', 'late'), lateDays: count('late'), absentDays: count('absent'), leaveDays: count('leave') }
    })
}

/** Most absent first, then most late, then by name. */
export function worstFirst(a: MonthPerson, b: MonthPerson): number {
  return b.absentDays - a.absentDays || b.lateDays - a.lateDays || a.row.name.localeCompare(b.row.name)
}

export function inMonthPreset(p: MonthPerson, preset: MonthPreset): boolean {
  return preset === 'late' ? p.lateDays >= OFTEN_LATE : p.absentDays > 0
}

export function monthPresetCounts(people: readonly MonthPerson[]): Record<string, number> {
  return { '': people.length, late: people.filter((p) => inMonthPreset(p, 'late')).length, absent: people.filter((p) => inMonthPreset(p, 'absent')).length }
}
