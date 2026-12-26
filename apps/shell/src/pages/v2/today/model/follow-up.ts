/**
 * "Students to follow up" on the vice principal's Today: who is out, which of
 * them home has said nothing about, and how many came late.
 */
import type { AttendanceListItemDto } from '@aibrains/shared-types'

export interface FollowUpDay {
  /** Absent or excused. */
  absent: number
  /** Absent with no reason, no note and no leave asked, by name. */
  noWord: { studentId: string; name: string }[]
  late: number
}

export function followUpDay(records: readonly AttendanceListItemDto[], onLeave: ReadonlyMap<string, unknown> = new Map()): FollowUpDay {
  const out = new Set<string>()
  const late = new Set<string>()
  const noWord = new Map<string, string>()
  for (const r of records) {
    if (r.status === 'late' || r.status === 'tardy') late.add(r.studentId)
    if (r.status !== 'absent' && r.status !== 'excused') continue
    out.add(r.studentId)
    if (r.status === 'absent' && !r.excuseReason?.trim() && !r.notes?.trim() && !onLeave.has(r.studentId)) noWord.set(r.studentId, r.studentName || r.studentNumber || '')
  }
  return {
    absent: out.size,
    noWord: [...noWord].map(([studentId, name]) => ({ studentId, name })).sort((a, b) => a.name.localeCompare(b.name)),
    late: late.size,
  }
}
