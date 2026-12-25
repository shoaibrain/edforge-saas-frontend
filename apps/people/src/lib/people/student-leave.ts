/**
 * Student leave on the Leave page, as data: what waits for the viewer, what
 * waits for another class's teacher, what is approved and still ahead, and
 * the one line over them. The server sends a request's reason only to those
 * who may decide it, so a reason is how a request is known to be the viewer's.
 */
import type { StudentLeaveResponseDto, StudentListItemDto } from '@aibrains/shared-types'

export interface StudentLeaveRow {
  leave: StudentLeaveResponseDto
  /** Undefined until the roster names them. */
  name?: string
  /** "8 B", as the school writes it. */
  klass?: string
  photoUrl?: string
  waiting: boolean
  /** The viewer is one of those who may answer it. */
  mine: boolean
}

type Listed = Pick<StudentListItemDto, 'studentId' | 'firstName' | 'lastName'> & { currentGradeLevel?: string; classSection?: string; photoUrl?: string | null }

/** By the first day, then the longer leave. */
const byStart = (a: StudentLeaveResponseDto, b: StudentLeaveResponseDto) => a.fromDate.localeCompare(b.fromDate) || b.toDate.localeCompare(a.toDate)

export function studentLeaveRows(leaves: readonly StudentLeaveResponseDto[], roster: ReadonlyMap<string, Listed>): StudentLeaveRow[] {
  return leaves
    .filter((l) => l.status === 'pending' || l.status === 'approved')
    .sort(byStart)
    .map((leave) => {
      const s = roster.get(leave.studentId)
      return {
        leave,
        name: s && `${s.firstName} ${s.lastName}`,
        klass: [s?.currentGradeLevel, s?.classSection].filter(Boolean).join(' ') || undefined,
        photoUrl: s?.photoUrl ?? undefined,
        waiting: leave.status === 'pending',
        mine: leave.reason !== undefined,
      }
    })
}

export const onDay = (r: StudentLeaveRow, day: string) => r.leave.fromDate <= day && r.leave.toDate >= day

/** The viewer's classes in these requests, the ones they answer for first. */
export function leaveClasses(rows: readonly StudentLeaveRow[]): string[] {
  return [...new Set([...rows.filter((r) => r.mine), ...rows.filter((r) => !r.mine)].flatMap((r) => r.klass ?? []))]
}

/** Requests another class's homeroom teacher answers, by class. */
export function othersByClass(rows: readonly StudentLeaveRow[]): Array<{ klass: string | undefined; rows: StudentLeaveRow[] }> {
  const others = rows.filter((r) => r.waiting && !r.mine)
  return [...new Set(others.map((r) => r.klass))].map((klass) => ({ klass, rows: others.filter((r) => r.klass === klass) }))
}

export type StudentLead = { kind: 'started' | 'next' | 'last'; row: StudentLeaveRow }

/**
 * The line over the list: leave that started today with no answer; failing
 * that the next to start, which a teacher is told only when it is the last one
 * left for them. Nothing is drawn for a request whose days began before today.
 */
export function studentLead(waiting: readonly StudentLeaveRow[], today: string, leads: boolean): StudentLead | undefined {
  const started = waiting.find((r) => r.leave.fromDate === today)
  if (started) return { kind: 'started', row: started }
  const next = waiting[0]
  if (!next || next.leave.fromDate < today) return undefined
  if (leads) return { kind: 'next', row: next }
  return waiting.length === 1 ? { kind: 'last', row: next } : undefined
}
