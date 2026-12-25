/**
 * The classroom's pushed screen on a phone (spec #756 §6.3, board D7): the
 * rules behind its first frame, its header, its grouped rows and the dock's
 * actions. Pure, so each rule is unit-tested; the hook that feeds them is
 * `components/classrooms/classroom-page/useClassroomGlance`.
 */
import { DAY_IDS, type DayId, type Meeting } from './classroom-rules'
import { classRate, pickTerm, periodId, sortPeriods, type ProgressPeriod } from './progress'
import { isTaken } from './school/attendance'

// ---------------------------------------------------------------------------
// First frame (spike SH-5)
// ---------------------------------------------------------------------------

/**
 * The records in a cached list query: an infinite query's pages, a page with
 * `items`, or a plain array. Anything else holds none.
 */
export function itemsOf<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[]
  if (!data || typeof data !== 'object') return []
  const pages = (data as { pages?: unknown }).pages
  if (Array.isArray(pages)) return pages.flatMap((page) => itemsOf<T>(page))
  const items = (data as { items?: unknown }).items
  return Array.isArray(items) ? (items as T[]) : []
}

/** The first record any of the cached lists holds that `match` picks. */
export function findCached<T>(lists: ReadonlyArray<readonly [unknown, unknown]>, match: (item: T) => boolean): T | undefined {
  for (const [, data] of lists) {
    const hit = itemsOf<T>(data).find(match)
    if (hit) return hit
  }
  return undefined
}

// ---------------------------------------------------------------------------
// The dock's actions (§4.2: the pushed row)
// ---------------------------------------------------------------------------

/**
 * Today's state for the classroom: taken (true), not yet (false), not known
 * yet (null). Taken is every student on the roster marked (S3-02, one rule
 * with classroomToday); while the roster size is unknown, any mark counts.
 */
export function takenToday(
  records: ReadonlyArray<{ studentId?: string }> | undefined,
  seededRecorded: number | null | undefined,
  enrolled?: number,
): boolean | null {
  const recorded = records ? new Set(records.map((r, i) => r.studentId ?? i)).size : typeof seededRecorded === 'number' ? seededRecorded : null
  if (recorded === null) return null
  if (enrolled === undefined) return recorded > 0
  return isTaken({ studentCount: enrolled, recordedCount: recorded })
}

/**
 * "Take attendance" is the pushed screen's primary action only while the
 * person may take it, the classroom is open, and today is known to have no
 * marks yet. Not known yet shows nothing, so the pill never offers a roll call
 * that is already taken.
 */
export function offersTakeAttendance({ canTake, closed, taken }: { canTake: boolean; closed: boolean; taken: boolean | null }): boolean {
  return canTake && !closed && taken === false
}

/**
 * "Enter marks", the one secondary circle: the person may record this
 * classroom's marks, it is open, its term is known, and the term is not
 * finalized. The same conditions the Progress page opens its marks step on.
 */
export function offersEnterMarks({
  canEnter,
  closed,
  termId,
  allFinal,
  courseId,
  teacherId,
}: {
  canEnter: boolean
  closed: boolean
  termId: string | null
  allFinal: boolean
  courseId?: string
  teacherId?: string
}): boolean {
  return canEnter && !closed && !!termId && !allFinal && !!courseId && !!teacherId
}

// ---------------------------------------------------------------------------
// Today
// ---------------------------------------------------------------------------

/** The weekday of a calendar day (YYYY-MM-DD), as the school's days and meetings name it. */
export function dayIdOf(day: string): DayId {
  return DAY_IDS[new Date(`${day}T00:00:00Z`).getUTCDay()]
}

export interface ClassPeriodLike {
  periodId: string
  startTime: string
}

export type PeriodToday =
  | { kind: 'today'; start: string }
  /** The classroom meets on other days, not this one. */
  | { kind: 'notToday' }
  /** No meetings are set. */
  | { kind: 'unset' }

/**
 * When the classroom meets today: the earliest of today's periods, from the
 * school's class periods. `meetings` come from `meetingsOf`, so a classroom
 * saved with one period meets in it on every school day.
 */
export function periodToday(meetings: readonly Meeting[], periods: readonly ClassPeriodLike[], day: DayId): PeriodToday {
  if (meetings.length === 0) return { kind: 'unset' }
  const ids = new Set(meetings.filter((m) => m.dayId === day).map((m) => m.periodId))
  const starts = periods.filter((p) => ids.has(p.periodId)).map((p) => p.startTime).sort()
  return starts.length > 0 ? { kind: 'today', start: starts[0] } : { kind: 'notToday' }
}

/** The topic of the newest published classwork, else the newest topic; null when the classroom has none. */
export function currentTopic(data: {
  topics?: ReadonlyArray<{ topicId: string; name: string; createdAt: string }>
  items?: ReadonlyArray<{ topicId?: string; topicName?: string; status: string; publishedAt?: string; updatedAt?: string; createdAt?: string }>
} | null | undefined): string | null {
  if (!data) return null
  const topics = data.topics ?? []
  const names = new Map(topics.map((t) => [t.topicId, t.name]))
  const when = (i: { publishedAt?: string; updatedAt?: string; createdAt?: string }) => i.publishedAt ?? i.updatedAt ?? i.createdAt ?? ''
  const published = (data.items ?? [])
    .filter((i) => i.status === 'published' && (i.topicName || (i.topicId && names.has(i.topicId))))
    .sort((a, b) => when(b).localeCompare(when(a)))
  const latest = published[0]
  if (latest) return latest.topicName || names.get(latest.topicId ?? '') || null
  const newest = [...topics].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  return newest?.name ?? null
}

// ---------------------------------------------------------------------------
// Class
// ---------------------------------------------------------------------------

export type Timetable =
  | { kind: 'range'; from: DayId; to: DayId }
  | { kind: 'days'; days: DayId[] }
  | { kind: 'unset' }

/**
 * The days the classroom meets, as a school reads them: "Sun to Fri" for three
 * or more days in a row, otherwise each day ("Sun, Wed").
 */
export function timetableOf(meetings: readonly Meeting[]): Timetable {
  const days = [...new Set(meetings.map((m) => DAY_IDS.indexOf(m.dayId as DayId)))].filter((d) => d >= 0).sort((a, b) => a - b)
  if (days.length === 0) return { kind: 'unset' }
  const inARow = days.every((d, i) => i === 0 || d === days[i - 1] + 1)
  if (inARow && days.length >= 3) return { kind: 'range', from: DAY_IDS[days[0]], to: DAY_IDS[days[days.length - 1]] }
  return { kind: 'days', days: days.map((d) => DAY_IDS[d]) }
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

/**
 * The window "Attendance this month" and "Absent 3+ days" read: the last 30
 * days, the window People and Progress read, so the three share one cache and
 * one figure.
 */
export const MONTH_DAYS = 30

export interface TrendLike {
  rate: number
  totalDays: number
  absentDays: number
  expectedDays?: number
  recordedDays?: number
  coveragePct?: number | null
}

/** Below this share of the window's school days marked, the class's rate says too little to show on its own. */
export const MIN_MARKED_SHARE = 0.5

/**
 * The classroom's attendance over the window, counted as Progress counts it:
 * each student's present days over their recorded days, averaged over the
 * students with a recorded day (never a sum of seats). `rate` is a whole
 * percent, null while no day is recorded. `absent3` counts students absent on
 * three or more days.
 */
export function monthAttendance(
  trends: Readonly<Record<string, TrendLike>>,
  studentIds: readonly string[],
): { rate: number | null; absent3: number; days?: { recorded: number; expected: number } } {
  const rates: number[] = []
  let absent3 = 0
  let recorded = 0
  let expected = 0
  for (const id of studentIds) {
    const trend = trends[id]
    if (!trend) continue
    // The server sends the share of expected days that are marked, not their count.
    recorded = Math.max(recorded, trend.recordedDays ?? Math.round(((trend.coveragePct ?? 0) / 100) * (trend.expectedDays ?? 0)))
    expected = Math.max(expected, trend.expectedDays ?? 0)
    if (trend.totalDays > 0) rates.push(trend.rate)
    if (trend.absentDays >= 3) absent3 += 1
  }
  const mean = classRate(rates)
  return { rate: mean === null ? null : Math.round(mean), absent3, ...(expected > 0 ? { days: { recorded: Math.min(recorded, expected), expected } } : {}) }
}

/** The term the classroom's marks are entered for today: the Progress page's own pick (the year itself with no terms set up). */
export function termOf(periods: readonly ProgressPeriod[], today: string, yearId: string): { id: string; name: string | null } | null {
  if (periods.length === 0) return yearId ? { id: yearId, name: null } : null
  const id = pickTerm(periods, today)
  if (!id) return null
  return { id, name: sortPeriods(periods).find((p) => periodId(p) === id)?.name ?? null }
}

export interface GradeLike {
  studentId: string
  termId: string
  isFinal: boolean
  assignments?: ReadonlyArray<{ earnedPoints?: number; isMissing?: boolean }>
}

/**
 * Marks entered this term: students on the roster with at least one mark (or
 * a missing mark) in the term, out of the roster. `allFinal` once every one of
 * them is finalized.
 */
export function termMarks(grades: readonly GradeLike[], termId: string, rosterIds: readonly string[]): { entered: number; total: number; allFinal: boolean } {
  const onRoster = new Set(rosterIds)
  const marked = new Map<string, boolean>()
  for (const g of grades) {
    if (g.termId !== termId || !onRoster.has(g.studentId)) continue
    const counted = (g.assignments ?? []).some((a) => typeof a.earnedPoints === 'number' || a.isMissing)
    if (!counted) continue
    marked.set(g.studentId, (marked.get(g.studentId) ?? true) && g.isFinal)
  }
  const entered = marked.size
  return { entered, total: onRoster.size, allFinal: entered > 0 && [...marked.values()].every(Boolean) }
}

export type TermExamPaper =
  | { kind: 'paper'; examId: string; examCourseId: string; grade: string | null }
  | { kind: 'noPaper' }
  | { kind: 'noExam' }

/**
 * Where this classroom's term marks belong: its course's paper in the term's
 * exam for its grade, the final exam first. A term exam with no paper for the
 * course is `noPaper`; no exam for the term and grade at all is `noExam`;
 * undefined while the papers load.
 */
export function termExamPaper(
  exams: readonly { examId: string; termId: string; examType?: string; gradeLevels?: readonly string[] }[],
  papersByExam: ReadonlyMap<string, readonly { examCourseId: string; courseId: string }[] | undefined>,
  target: { termId: string; courseId: string | undefined; grade: string | null },
): TermExamPaper | undefined {
  const here = exams
    .filter((e) => e.termId === target.termId && (!target.grade || !e.gradeLevels?.length || e.gradeLevels.includes(target.grade)))
    .sort((a, b) => Number(b.examType === 'final') - Number(a.examType === 'final'))
  if (here.length === 0) return { kind: 'noExam' }
  if (!target.courseId) return { kind: 'noPaper' }
  for (const e of here) {
    const paper = papersByExam.get(e.examId)?.find((p) => p.courseId === target.courseId)
    if (paper) return { kind: 'paper', examId: e.examId, examCourseId: paper.examCourseId, grade: target.grade && e.gradeLevels?.includes(target.grade) ? target.grade : null }
  }
  return here.every((e) => papersByExam.get(e.examId) !== undefined) ? { kind: 'noPaper' } : undefined
}

/** The exam page's mark sheet for a paper, narrowed to this classroom. */
export function examMarksSearch(paper: Extract<TermExamPaper, { kind: 'paper' }>, sectionId: string) {
  return { tab: 'marks' as const, paper: paper.examCourseId, section: sectionId, ...(paper.grade && { grade: paper.grade }) }
}
