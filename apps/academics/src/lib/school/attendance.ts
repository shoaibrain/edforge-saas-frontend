/**
 * Attendance rules for the school-wide tabs: a classroom's status today, the
 * share of students at school so far, and whether a student's absences make
 * them chronically absent. Counting follows the school's attendance policy:
 * its attending categories (tardy and remote count as present by default), a
 * half day as half, and excused as absent unless the policy says otherwise.
 */

export type TodayState = 'taken' | 'in_progress' | 'not_taken' | 'off'

export interface ClassroomToday {
  state: TodayState
  recorded: number
  total: number
}

/** A classroom's attendance today from the overview's per-classroom counts. */
export function classroomToday(
  entry: { studentCount: number; recordedCount: number; isComplete?: boolean } | undefined,
  meetsToday = true,
): ClassroomToday {
  if (!meetsToday) return { state: 'off', recorded: 0, total: entry?.studentCount ?? 0 }
  if (!entry) return { state: 'not_taken', recorded: 0, total: 0 }
  const { studentCount: total, recordedCount: recorded } = entry
  if (entry.isComplete || (total > 0 && recorded >= total)) return { state: 'taken', recorded, total }
  if (recorded > 0) return { state: 'in_progress', recorded, total }
  return { state: 'not_taken', recorded, total }
}

export interface CountingPolicy {
  attendingCategories?: readonly string[]
  excusedTreatment?: 'absent_for_rate' | 'present_for_rate'
  chronicThresholdPct?: number
  atRiskThresholdPct?: number
}

const DEFAULT_ATTENDING = ['present', 'late', 'tardy', 'remote']

export interface AtSchool {
  /** Unique students with any record today. */
  marked: number
  /** Students counted at school (half days as half). */
  present: number
  absent: number
  tardy: number
  /** present ÷ marked, 0–100; null when nobody is marked. */
  rate: number | null
}

/**
 * The share of marked students at school today. A student with records in
 * several classrooms counts once, at their best status: present in any
 * classroom counts the day.
 */
export function atSchool(records: ReadonlyArray<{ studentId: string; status: string }>, policy: CountingPolicy = {}): AtSchool {
  const attending = new Set((policy.attendingCategories?.length ? policy.attendingCategories : DEFAULT_ATTENDING).map((s) => s.toLowerCase()))
  if (policy.excusedTreatment === 'present_for_rate') attending.add('excused')
  const weight = (status: string): number => {
    const s = status.toLowerCase()
    if (attending.has(s)) return 1
    if (s === 'half_day') return 0.5
    if (s === 'early_departure') return 1
    return 0
  }
  const best = new Map<string, { w: number; tardy: boolean }>()
  for (const r of records) {
    const w = weight(r.status)
    const tardy = r.status === 'late' || r.status === 'tardy'
    const prev = best.get(r.studentId)
    if (!prev || w > prev.w) best.set(r.studentId, { w, tardy: tardy && w > 0 })
  }
  let present = 0
  let absent = 0
  let tardy = 0
  for (const v of best.values()) {
    present += v.w
    if (v.w === 0) absent += 1
    if (v.tardy) tardy += 1
  }
  const marked = best.size
  return { marked, present, absent, tardy, rate: marked > 0 ? Math.min(100, Math.round((present / marked) * 1000) / 10) : null }
}

export type AbsenceStanding = 'chronic' | 'ok' | 'too_new'

/** Fewer school days than this since joining and a student is not judged yet. */
export const MIN_SCHOOL_DAYS = 10

/**
 * Chronically absent: missed at least the policy's chronic share of school
 * days since joining (10% by default). `rate` is the share attended, 0–100.
 */
export function absenceStanding(rate: number, schoolDays: number, policy: CountingPolicy = {}): AbsenceStanding {
  if (schoolDays < MIN_SCHOOL_DAYS) return 'too_new'
  const chronic = policy.chronicThresholdPct ?? 10
  return 100 - rate >= chronic ? 'chronic' : 'ok'
}

/** Today in words, for the chip and for screen readers. */
export function todayLabel(today: ClassroomToday, t: (k: string, v?: Record<string, unknown>) => string, present?: number): string {
  switch (today.state) {
    case 'taken':
      return typeof present === 'number' ? t('school.today.here', { present, total: today.total }) : t('school.today.taken')
    case 'in_progress':
      return t('school.today.inProgress', { recorded: today.recorded, total: today.total })
    case 'off':
      return t('school.today.off')
    default:
      return t('school.today.notTaken')
  }
}
