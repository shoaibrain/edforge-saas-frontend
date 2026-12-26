/**
 * The coarse present / absent / excused buckets for attendance summaries.
 * Late, remote, half day and left early count as attending, as the counting
 * policy's attending categories do; this is for the summary a person reads,
 * not the rate's numerator.
 */
import type { AttendanceStatus } from '../../services/academics.service'

export type AttendanceBucket = 'present' | 'absent' | 'excused'

// `tardy` is an older mark the server still stores on some days; it reads as late.
const BUCKET: Record<AttendanceStatus | 'tardy', AttendanceBucket> = {
  tardy: 'present',
  present: 'present',
  late: 'present',
  remote: 'present',
  half_day: 'present',
  early_departure: 'present',
  absent: 'absent',
  excused: 'excused',
}

/** Present / absent / excused counts for a set of marks; unmarked entries are ignored. */
export function summarizeByBucket(
  statuses: Array<AttendanceStatus | 'tardy' | null | undefined>,
): { present: number; absent: number; excused: number; total: number } {
  let present = 0
  let absent = 0
  let excused = 0
  for (const s of statuses) {
    if (!s) continue
    const bucket = BUCKET[s]
    if (bucket === 'present') present++
    else if (bucket === 'absent') absent++
    else if (bucket === 'excused') excused++
  }
  return { present, absent, excused, total: present + absent + excused }
}

/**
 * The roll call's one mark set on every width (P-5, R4-1): Present, Absent
 * and Late are always visible; Excused and Remote sit behind one ⋯ control
 * with the note. Remote counts as present; Excused is counted apart.
 * Labels come from `attendance.status.<status>.{label,short}`.
 */
export const ROLL_VISIBLE = ['present', 'absent', 'late'] as const satisfies readonly AttendanceStatus[]
export const ROLL_MORE = ['excused', 'remote'] as const satisfies readonly AttendanceStatus[]

export type RollVisible = (typeof ROLL_VISIBLE)[number]

/** A status the P / A / L control does not show: the ⋯ shows its letter instead. */
export function isBehindMore(status: AttendanceStatus | null | undefined): status is AttendanceStatus {
  return !!status && !(ROLL_VISIBLE as readonly string[]).includes(status)
}
