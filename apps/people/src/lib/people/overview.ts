/**
 * What the People overview lists, from the same roster rows as Staff: the
 * things that need the operator, who is away today, and what is coming up.
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { dayStatusOf, type RegisterLine } from './attendance'
import { isTaken, isWaiting } from './leave'
import { hasFlag, type PersonRow, type StaffFlag } from './roster'

export type NeedKind = 'requests' | StaffFlag

export interface Need {
  kind: NeedKind
  count: number
  /** Up to three names, for the line under the count. */
  names: string[]
}

const NEED_ORDER: NeedKind[] = ['requests', 'leftlogin', 'noroom', 'invited', 'nologin', 'nophone']

/** Someone who left but can still sign in is a danger; everything else waits for an answer. */
export function needTone(kind: NeedKind): 'danger' | 'warning' {
  return kind === 'leftlogin' ? 'danger' : 'warning'
}

/** Most urgent first: dangers ahead of the rest, otherwise in the usual order. */
export function byUrgency(needs: readonly Need[]): Need[] {
  return needs.slice().sort((a, b) => Number(needTone(b.kind) === 'danger') - Number(needTone(a.kind) === 'danger'))
}

export function needsYou(rows: readonly PersonRow[], leaves: readonly LeaveRequestResponseDto[]): Need[] {
  const byFlag = (f: StaffFlag) => rows.filter((r) => hasFlag(r, f))
  const waiting = leaves.filter((l) => isWaiting(l.status))
  return NEED_ORDER.map((kind): Need => {
    if (kind === 'requests') return { kind, count: waiting.length, names: waiting.slice(0, 3).map((l) => l.staffName) }
    const people = byFlag(kind)
    return { kind, count: people.length, names: people.slice(0, 3).map((r) => r.name) }
  }).filter((n) => n.count > 0)
}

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

export type PhoneNeedKind = 'signIn' | 'requests' | 'leftlogin' | 'noroom' | 'nophone'

export interface PhoneNeed {
  kind: PhoneNeedKind
  count: number
}

const PHONE_NEED_ORDER: PhoneNeedKind[] = ['signIn', 'requests', 'leftlogin', 'noroom', 'nophone']

/**
 * The phone overview's Needs you (#756 §6.4, board E1), one line each. Staff
 * who can't sign in lead, since they can't take attendance or enter marks
 * (PE-1); `cantSignIn` is the dock's Staff badge figure, so the two agree.
 * Then leave to answer, people who left but can still sign in, teachers
 * without a classroom (only once the classrooms are read: before that every
 * teacher would look roomless) and phone numbers to add. A row whose count
 * is unknown or zero is left out.
 */
export function phoneNeeds(needs: readonly Need[], cantSignIn: number | undefined, classroomsKnown: boolean): PhoneNeed[] {
  const of = (kind: NeedKind) => needs.find((n) => n.kind === kind)?.count ?? 0
  const counts: Record<PhoneNeedKind, number | undefined> = {
    signIn: cantSignIn,
    requests: of('requests'),
    leftlogin: of('leftlogin'),
    noroom: classroomsKnown ? of('noroom') : undefined,
    nophone: of('nophone'),
  }
  return PHONE_NEED_ORDER.flatMap((kind) => {
    const count = counts[kind]
    return count ? [{ kind, count }] : []
  })
}
