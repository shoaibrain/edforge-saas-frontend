/**
 * What the People overview lists, from the same roster rows as Staff: who
 * is away today, what is coming up, and the week's leave.
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { dayStatusOf, type RegisterLine } from './attendance'
import { isTaken } from './leave'
import type { PersonRow } from './roster'

export interface ComingUp {
  kind: 'leaveStarts' | 'returns' | 'starts'
  date: string
  name: string
  staffId: string
  leave?: LeaveRequestResponseDto
}

/** The next `days` days: approved leave that starts, people who come back, and new starters. */
export function comingUp(rows: readonly PersonRow[], leaves: readonly LeaveRequestResponseDto[], today: string, until: string): ComingUp[] {
  const out: ComingUp[] = []
  const nameOf = new Map(rows.map((r) => [r.id, r.name]))
  for (const l of leaves) {
    if (!isTaken(l.status)) continue
    const name = nameOf.get(l.staffId) ?? l.staffName
    if (l.startDate > today && l.startDate <= until) out.push({ kind: 'leaveStarts', date: l.startDate, name, staffId: l.staffId, leave: l })
    const back = nextDay(l.endDate)
    if (l.startDate <= today && back > today && back <= until) out.push({ kind: 'returns', date: back, name, staffId: l.staffId, leave: l })
  }
  for (const r of rows) {
    const hire = r.staff.hireDate?.slice(0, 10)
    if (hire && hire > today && hire <= until && r.onStaff) out.push({ kind: 'starts', date: hire, name: r.name, staffId: r.id })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
}

function nextDay(day: string): string {
  return new Date(Date.parse(`${day.slice(0, 10)}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
}

/** People away today, longest absence last. */
export function awayToday(rows: readonly PersonRow[]): PersonRow[] {
  return rows
    .filter((r) => r.today.kind === 'leave' || r.today.kind === 'long')
    .sort((a, b) => {
      const end = (r: PersonRow) => (r.today.kind === 'leave' || r.today.kind === 'long' ? r.today.leave.endDate : '')
      return end(a).localeCompare(end(b)) || a.name.localeCompare(b.name)
    })
}

export interface AwayPerson {
  row: PersonRow
  /** The approved leave they are on, when that is why they are away. */
  leave?: LeaveRequestResponseDto
  /** Marked not in on today's saved staff attendance. */
  notIn: boolean
}

/**
 * Who is away today on the phone overview (#756 §6.4, board E1): approved
 * leave from the roster, soonest back first; then, once today's staff
 * attendance is saved (`lines` is that day's register, null until then),
 * anyone marked on leave without approved leave and anyone marked not in.
 * Before the day is saved nobody is called "not in".
 */
export function awayPeople(rows: readonly PersonRow[], lines: readonly RegisterLine[] | null): AwayPerson[] {
  const onLeave: AwayPerson[] = awayToday(rows).map((row) => ({ row, leave: row.today.kind === 'leave' || row.today.kind === 'long' ? row.today.leave : undefined, notIn: false }))
  if (!lines) return onLeave
  const listed = new Set(onLeave.map((a) => a.row.id))
  const rest = lines.filter((l) => !listed.has(l.row.id))
  return [
    ...onLeave,
    ...rest.filter((l) => dayStatusOf(l) === 'leave').map((l) => ({ row: l.row, notIn: false })),
    ...rest.filter((l) => dayStatusOf(l) === 'notIn').map((l) => ({ row: l.row, notIn: true })),
  ]
}

export interface WeekLeaveItem {
  kind: 'away' | 'leaveStarts' | 'returns'
  name: string
  staffId: string
  leave?: LeaveRequestResponseDto
}

export interface WeekLeaveDay {
  date: string
  items: WeekLeaveItem[]
}

/**
 * The week's leave as a timeline (P-3 People board, "Leave this week"):
 * today, who is away; then each day of the next `days` on which approved
 * leave starts or someone comes back. Days with nothing are left out; at
 * most `limit` days, soonest first.
 */
export function weekLeave(rows: readonly PersonRow[], leaves: readonly LeaveRequestResponseDto[], today: string, days = 7, limit = 4): WeekLeaveDay[] {
  const out: WeekLeaveDay[] = []
  const away = awayToday(rows)
  if (away.length > 0) {
    out.push({
      date: today,
      items: away.map((r) => ({ kind: 'away' as const, name: r.name, staffId: r.id, leave: r.today.kind === 'leave' || r.today.kind === 'long' ? r.today.leave : undefined })),
    })
  }
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + (days - 1) * 86_400_000).toISOString().slice(0, 10)
  for (const c of comingUp(rows, leaves, today, until)) {
    if (c.kind === 'starts') continue
    const date = c.date.slice(0, 10)
    let day = out.find((d) => d.date === date)
    if (!day) {
      day = { date, items: [] }
      out.push(day)
    }
    day.items.push({ kind: c.kind, name: c.name, staffId: c.staffId, leave: c.leave })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, limit)
}
