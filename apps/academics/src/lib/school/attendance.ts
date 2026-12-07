/**
 * Attendance rules for the school-wide tabs: a classroom's status today and
 * the share of students at school so far. Counting follows the school's
 * attendance policy: its attending categories (tardy and remote count as
 * present by default), a half day as half, and excused as absent unless the
 * policy says otherwise.
 */

export type TodayState = 'taken' | 'in_progress' | 'not_taken' | 'off'

export interface ClassroomToday {
  state: TodayState
  recorded: number
  total: number
}

/** One classroom's counts for the day, as `/sections/summary` or the attendance overview gives them. */
export interface ClassroomMarks {
  /** Students on the roster. */
  studentCount: number
  /** Roster students with a record for the day. */
  recordedCount: number
  /** Of those, the students counted present, when the read says. */
  presentCount?: number
  /** The server says every student on the roster is marked. */
  isComplete?: boolean
}

/** Taken: every enrolled student is marked (a classroom with nobody on its roster is never taken). */
export function isTaken(entry: ClassroomMarks): boolean {
  return entry.isComplete === true || (entry.studentCount > 0 && entry.recordedCount >= entry.studentCount)
}

/** A classroom's attendance today from the overview's per-classroom counts. */
export function classroomToday(entry: ClassroomMarks | undefined, meetsToday = true): ClassroomToday {
  if (!meetsToday) return { state: 'off', recorded: 0, total: entry?.studentCount ?? 0 }
  if (!entry) return { state: 'not_taken', recorded: 0, total: 0 }
  const { studentCount: total, recordedCount: recorded } = entry
  if (isTaken(entry)) return { state: 'taken', recorded, total }
  if (recorded > 0) return { state: 'in_progress', recorded, total }
  return { state: 'not_taken', recorded, total }
}

/**
 * The school's classrooms today, one rule for every surface (S3-02, L-22):
 * "113 of 272 marked · 4 of 10 classrooms taken". A classroom with nobody on
 * its roster has nothing to take and is not counted. The share present waits
 * until every classroom is taken (null before), and until each says who was
 * present, so a half-marked morning never reads as the day's figure.
 */
export interface ClassroomsToday {
  /** Students marked, each classroom capped at its roster. */
  marked: number
  /** Students on the counted classrooms' rosters. */
  enrolled: number
  classroomsTaken: number
  classrooms: number
  /** Present ÷ marked, a whole percent, once the day is complete; else null. */
  presentPct: number | null
}

export function classroomsToday(entries: readonly ClassroomMarks[]): ClassroomsToday {
  let marked = 0
  let enrolled = 0
  let taken = 0
  let classrooms = 0
  let present = 0
  let presentKnown = true
  for (const e of entries) {
    if (e.studentCount <= 0) continue
    classrooms += 1
    enrolled += e.studentCount
    marked += Math.min(e.recordedCount, e.studentCount)
    if (isTaken(e)) taken += 1
    if (e.presentCount === undefined) presentKnown = false
    else present += e.presentCount
  }
  const complete = classrooms > 0 && taken === classrooms
  return {
    marked,
    enrolled,
    classroomsTaken: taken,
    classrooms,
    presentPct: complete && presentKnown && marked > 0 ? Math.round((present / marked) * 100) : null,
  }
}

/** A `/sections/summary` item's day as ClassroomMarks; present follows the school's counting policy. */
export function summaryDay(
  item: { studentCount: number; attendance: { recordedCount: number; byStatus: Record<string, number>; state: string } },
  policy: CountingPolicy = {},
): ClassroomMarks {
  const attending = attendingSet(policy)
  let present = 0
  for (const [status, count] of Object.entries(item.attendance.byStatus ?? {})) {
    const s = status.toLowerCase()
    if (attending.has(s) || s === 'early_departure') present += count
    else if (s === 'half_day') present += count / 2
  }
  return {
    studentCount: item.studentCount,
    recordedCount: item.attendance.recordedCount,
    presentCount: present,
    isComplete: item.attendance.state === 'complete',
  }
}

/**
 * The school's day from the sections summary (S4-03): the same marked and
 * classrooms-taken figures as every surface (`classroomsToday`), the share
 * present so far (present ÷ marked, null before anyone is marked), and the
 * absent and tardy counts, all from per-classroom counts in one read.
 */
export interface SummarySchoolDay extends ClassroomsToday {
  /** Present ÷ marked so far, 0–100 to one decimal; null when nobody is marked. */
  rateSoFar: number | null
  absent: number
  tardy: number
}

export function summarySchoolDay(
  items: ReadonlyArray<{ studentCount: number; attendance: { recordedCount: number; byStatus: Record<string, number>; state: string } }>,
  policy: CountingPolicy = {},
): SummarySchoolDay {
  const live = items.filter((i) => i.studentCount > 0)
  const days = live.map((i) => summaryDay(i, policy))
  const counts = classroomsToday(days)
  const present = days.reduce((n, d) => n + Math.min(d.presentCount ?? 0, d.studentCount), 0)
  const status = (s: string) => live.reduce((n, i) => n + (i.attendance.byStatus?.[s] ?? 0), 0)
  return {
    ...counts,
    rateSoFar: counts.marked > 0 ? Math.min(100, Math.round((present / counts.marked) * 1000) / 10) : null,
    absent: status('absent'),
    tardy: status('late') + status('tardy'),
  }
}

export interface CountingPolicy {
  attendingCategories?: readonly string[]
  excusedTreatment?: 'absent_for_rate' | 'present_for_rate'
  chronicThresholdPct?: number
  atRiskThresholdPct?: number
}

const DEFAULT_ATTENDING = ['present', 'late', 'tardy', 'remote']

function attendingSet(policy: CountingPolicy): Set<string> {
  const attending = new Set((policy.attendingCategories?.length ? policy.attendingCategories : DEFAULT_ATTENDING).map((s) => s.toLowerCase()))
  if (policy.excusedTreatment === 'present_for_rate') attending.add('excused')
  return attending
}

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
  const attending = attendingSet(policy)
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

/**
 * Today's marks as the attendance step counts them. The day summary's
 * present/absent/excused split the students, and late is an overlay on
 * present, so a late student is taken out of present here.
 */
export function dayMarks(summary: { present: number; absent: number; late: number }): { present: number; absent: number; late: number } {
  return { present: Math.max(0, summary.present - summary.late), absent: summary.absent, late: summary.late }
}

/**
 * The school's "X of N students marked" (#976 QA P0-2): students with a record
 * for the day out of the students enrolled at the school, from the day's
 * school summary (the attendance overview's `todaySummary`, or the dashboard
 * overview's attendance). Classrooms › Attendance, Academics and Students all
 * read it, so the three show one denominator. A sum of classroom rosters is
 * not this number: a student in no classroom is still enrolled, and one in
 * two classrooms is counted once. Null without a summary, never a guess.
 */
export interface SchoolMarked {
  marked: number
  enrolled: number
}

export function schoolMarked(
  summary: { totalStudents: number; totalRecorded?: number; present?: number; absent?: number; excused?: number } | null | undefined,
): SchoolMarked | null {
  if (!summary || typeof summary.totalStudents !== 'number') return null
  const marked = summary.totalRecorded ?? (summary.present ?? 0) + (summary.absent ?? 0) + (summary.excused ?? 0)
  return { marked, enrolled: summary.totalStudents }
}
