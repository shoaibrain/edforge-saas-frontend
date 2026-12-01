/**
 * What the People overview lists, from the same roster rows as Staff: the
 * things that need the operator, who is away today, and what is coming up.
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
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

export interface PeriodLoad {
  /** 20 or more periods a week. */
  high: number
  /** 10 to 19. */
  mid: number
  /** Under 10. */
  low: number
}

/**
 * Teachers on staff by periods a week, from their classrooms' timetables.
 * Null when no teacher is on staff; `bands` is null until at least half the
 * teachers have a timetable, since bands over a few teachers mislead.
 */
export function periodLoad(rows: readonly PersonRow[]): { teachers: number; timetabled: number; bands: PeriodLoad | null } | null {
  const teachers = rows.filter((r) => r.onStaff && r.readiness.classrooms !== null)
  if (teachers.length === 0) return null
  const known = teachers.filter((r) => r.teaching.periods !== null)
  if (known.length * 2 < teachers.length) return { teachers: teachers.length, timetabled: known.length, bands: null }
  const out: PeriodLoad = { high: 0, mid: 0, low: 0 }
  for (const r of known) {
    const p = r.teaching.periods ?? 0
    out[p >= 20 ? 'high' : p >= 10 ? 'mid' : 'low'] += 1
  }
  return { teachers: teachers.length, timetabled: known.length, bands: out }
}
