/**
 * A month of staff attendance, one strip a person (people-attendance-attendance-month).
 * A saved entry wins over approved leave; a school day nobody marked is neither
 * in nor absent.
 */
import type { LeaveRequestResponseDto, StaffAttendanceDayDto } from '@aibrains/shared-types'
import { covers, isHalfDay, isTaken, weekdayOf } from './leave'
import type { PersonRow } from './roster'

/** `none`: a day still ahead, or before the person joined. `unmarked`: a school day with no record. */
export type MonthMark = 'in' | 'late' | 'absent' | 'leave' | 'closed' | 'unmarked' | 'none'

export interface MonthLine {
  row: PersonRow
  marks: ReadonlyArray<{ date: string; mark: MonthMark }>
  in: number
  late: number
  absent: number
  leave: number
}

export interface MonthInput {
  rows: readonly PersonRow[]
  days: readonly StaffAttendanceDayDto[]
  leaves: readonly LeaveRequestResponseDto[]
  dates: readonly string[]
  today: string
  openWeekdays: readonly number[]
  closed: ReadonlySet<string>
}

export const OFTEN_LATE = 3

/** A day counts as a school day when it is open, or somebody was marked on it anyway. */
export function monthSchoolDays({ days, dates, today, openWeekdays, closed }: Omit<MonthInput, 'rows' | 'leaves'>): string[] {
  const marked = new Set(days.map((d) => d.date))
  return dates.filter((d) => d <= today && (marked.has(d) || (openWeekdays.includes(weekdayOf(d)) && !closed.has(d))))
}

/** The first day of the latest spell of leave; days the school is closed don't break a spell. */
function latestLeave(marks: MonthLine['marks']): string {
  let start = ''
  let away = false
  for (const m of marks) {
    if (m.mark === 'closed') continue
    if (m.mark === 'leave' && !away) start = m.date
    away = m.mark === 'leave'
  }
  return start
}

export function monthLines(input: MonthInput): MonthLine[] {
  const { rows, days, leaves, dates, today } = input
  const school = new Set(monthSchoolDays(input))
  const byDate = new Map(days.map((d) => [d.date, new Map(d.entries.map((e) => [e.staffId, e]))]))
  // The list goes to pay: today's status never removes someone who was marked this month, or who left during it.
  const marked = new Set(days.flatMap((d) => d.entries.map((e) => e.staffId)))
  const leftOn = (r: PersonRow) => (r.today.kind === 'left' ? r.today.on?.slice(0, 10) : undefined)
  return rows
    .filter((r) => (r.onStaff && r.today.kind !== 'suspended') || marked.has(r.id) || (leftOn(r) ?? '') >= (dates[0] ?? today))
    .map((row) => {
      const hired = row.staff.hireDate?.slice(0, 10)
      const left = leftOn(row)
      const taken = leaves.filter((l) => l.staffId === row.id && isTaken(l.status))
      const marks = dates.map((date): { date: string; mark: MonthMark } => {
        const status = byDate.get(date)?.get(row.id)?.status
        if (date > today || (hired && date < hired) || (left && date > left && !status)) return { date, mark: 'none' }
        if (!school.has(date)) return { date, mark: 'closed' }
        if (status) return { date, mark: status === 'present' || status === 'half_day' ? 'in' : status === 'on_leave' ? 'leave' : status }
        const leave = taken.find((l) => covers(l, date))
        return { date, mark: leave && !isHalfDay(leave.durationType) ? 'leave' : 'unmarked' }
      })
      const count = (m: MonthMark) => marks.filter((x) => x.mark === m).length
      return { row, marks, in: count('in'), late: count('late'), absent: count('absent'), leave: count('leave') }
    })
    .sort((a, b) => Number(b.late >= OFTEN_LATE) - Number(a.late >= OFTEN_LATE) || b.absent - a.absent || b.late - a.late || latestLeave(b.marks).localeCompare(latestLeave(a.marks)) || a.row.name.localeCompare(b.row.name))
}
