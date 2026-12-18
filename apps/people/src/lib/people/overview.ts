/**
 * What the People overview shows, from the same roster rows as Staff: who
 * is away today, and the staff room as faces seated by department.
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { dayStatusOf, type RegisterLine } from './attendance'
import type { PersonRow } from './roster'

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
 * Who is away today on the overview (#756 §6.4, board E1): approved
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

export type SeatMark = 'in' | 'away' | 'unmarked'

export interface RoomDesk {
  /** The department as staff records name it; null for people without one. */
  department: string | null
  seats: Array<{ row: PersonRow; mark: SeatMark }>
}

/**
 * The staff room as faces (P5): everyone on staff and not suspended, seated
 * by department (A to Z, those without one last), by name within each. Whoever
 * is away leaves an empty seat; whoever today's saved attendance has not
 * marked yet waits.
 */
export function staffRoom(rows: readonly PersonRow[], awayIds: ReadonlySet<string>, unmarkedIds: ReadonlySet<string>): RoomDesk[] {
  const desks = new Map<string | null, RoomDesk['seats']>()
  const seated = rows.filter((r) => r.onStaff && r.today.kind !== 'suspended').sort((a, b) => a.name.localeCompare(b.name))
  for (const row of seated) {
    const department = row.staff.departmentName?.trim() || null
    const mark: SeatMark = awayIds.has(row.id) ? 'away' : unmarkedIds.has(row.id) ? 'unmarked' : 'in'
    desks.set(department, [...(desks.get(department) ?? []), { row, mark }])
  }
  return [...desks]
    .map(([department, seats]) => ({ department, seats }))
    .sort((a, b) => (a.department === null ? 1 : b.department === null ? -1 : a.department.localeCompare(b.department)))
}
