/**
 * Boarders marked Missing at night attendance, and residences that took none
 * last night. The server has no "missing" mark: an absent boarder with no leave
 * is one. Each residence is read at its latest saved night, so a boarder stays
 * listed until a save shows them in.
 */
import type { RollCallAlertsResponseDto } from '@aibrains/shared-types'

export interface MissingStudent {
  studentId: string
  name?: string
}

/** One residence's missing boarders, at the night whose attendance says so. */
export interface MissingGroup {
  residenceId: string
  residenceName: string
  night: string
  students: MissingStudent[]
}

export interface NotTaken {
  residenceId: string
  residenceName: string
  residents: number
}

type Read = RollCallAlertsResponseDto | undefined

/** `reads` is newest first: tonight, last night, then the nights before. */
export function nightCheck(reads: readonly Read[]): { missing: MissingGroup[]; notTaken: NotTaken[] } {
  const groups = new Map<string, MissingGroup>()
  const listed = new Set<string>()
  reads.forEach((read, i) => {
    for (const a of read?.absent ?? []) {
      // A newer night that was read and saved for this residence speaks instead. A night that couldn't be read hides no one.
      const newer = reads.slice(0, i).some((r) => !!r && !r.notTaken.some((n) => n.residenceId === a.residenceId))
      if (newer || listed.has(a.studentId)) continue
      listed.add(a.studentId)
      const group = groups.get(a.residenceId) ?? { residenceId: a.residenceId, residenceName: a.residenceName, night: read!.date, students: [] }
      group.students.push({ studentId: a.studentId, name: a.studentName })
      groups.set(a.residenceId, group)
    }
  })
  // Only last night: tonight's may simply not be due yet.
  return { missing: [...groups.values()], notTaken: reads[1]?.notTaken ?? [] }
}

/** Whether some residence has no saved attendance on any of these nights, so an older night must be read. */
export function needsOlderNight(reads: readonly Read[]): boolean {
  if (!reads.every(Boolean)) return false
  const [first, ...rest] = reads as RollCallAlertsResponseDto[]
  return !!first && first.notTaken.some((n) => rest.every((r) => r.notTaken.some((m) => m.residenceId === n.residenceId)))
}
