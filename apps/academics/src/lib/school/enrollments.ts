/**
 * Enrollments rules for the Enrollments tab: which stage a year's enrollment
 * is in (enrolled, left, finished, no-show; pending comes from students whose
 * admission was never finished), the exit reason in words, how the student
 * joined, the date that matters for each stage, and the day of the school year.
 * Pure, so the tab and tests share one implementation.
 */
import { sortGradeCodes } from '../../schemas/course.form'

export interface EnrollmentLike {
  enrollmentId: string
  studentId: string
  studentName?: string
  gradeLevel: string
  status: string
  enrollmentType?: string
  entryDate?: string
  enrollmentDate?: string
  exitWithdrawDate?: string
  withdrawalDate?: string
  actualGraduationDate?: string
  exitWithdrawTypeDescriptor?: string
  previousSchoolName?: string
  transferReason?: string
}

export type Stage = 'pending' | 'enrolled' | 'left' | 'finished' | 'noshow'

export const STAGES: readonly Stage[] = ['pending', 'enrolled', 'left', 'finished', 'noshow']

const LEFT = new Set(['withdrawn', 'transferred', 'expelled'])
const FINISHED = new Set(['graduated', 'completed'])

export function isNoShow(e: EnrollmentLike): boolean {
  const d = (e.exitWithdrawTypeDescriptor ?? '').toLowerCase().replace(/[\s_-]/g, '')
  return d === 'noshow' || d.endsWith('#noshow')
}

/** The stage of a year's enrollment. Pending students have no enrollment, so they never come through here. */
export function stageOf(e: EnrollmentLike): Exclude<Stage, 'pending'> {
  if (isNoShow(e)) return 'noshow'
  if (LEFT.has(e.status)) return 'left'
  if (FINISHED.has(e.status)) return 'finished'
  return 'enrolled'
}

export type ExitReason = 'moved' | 'transferred' | 'stopped' | 'expelled' | 'graduated' | 'deceased' | 'other'

const EXIT_CODES: Record<string, ExitReason> = {
  migrated: 'moved',
  transferredtootherschool: 'transferred',
  droppedout: 'stopped',
  expelledsuspended: 'expelled',
  graduated: 'graduated',
  deceased: 'deceased',
  other: 'other',
}

/** The exit reason from an Ed-Fi exit-type URI or code; null when there is none or it is unknown. */
export function exitReason(e: EnrollmentLike): ExitReason | null {
  const raw = e.exitWithdrawTypeDescriptor ?? ''
  if (!raw) return e.status === 'transferred' ? 'transferred' : null
  const code = raw.includes('#') ? raw.slice(raw.indexOf('#') + 1) : raw
  return EXIT_CODES[code.toLowerCase().replace(/[\s_-]/g, '')] ?? null
}

export type Joined = 'new' | 'returning' | 'transfer_in'

export function joinedAs(e: EnrollmentLike): Joined {
  if (e.enrollmentType === 'transfer') return 'transfer_in'
  if (e.enrollmentType === 'returning' || e.enrollmentType === 're_enrollment') return 'returning'
  return 'new'
}

/** The day that matters for the stage: when they joined, left or finished. */
export function stageDate(e: EnrollmentLike): string | null {
  const s = stageOf(e)
  if (s === 'enrolled') return e.entryDate ?? e.enrollmentDate ?? null
  if (s === 'finished') return e.actualGraduationDate ?? e.exitWithdrawDate ?? e.withdrawalDate ?? null
  return e.exitWithdrawDate ?? e.withdrawalDate ?? null
}

/**
 * The year's enrolments by stage, one count for the phone and desktop
 * Enrollments pages (S3-04). `joined` is the enrolled who are new or
 * transferred in this year (not returning); the enrolled headline itself is
 * the server's summary where it has one.
 */
export function stageCounts(enrollments: readonly EnrollmentLike[], pending: number): Record<Stage, number> & { joined: number } {
  const out: Record<Stage, number> & { joined: number } = { pending, enrolled: 0, left: 0, finished: 0, noshow: 0, joined: 0 }
  for (const e of enrollments) {
    const stage = stageOf(e)
    out[stage]++
    if (stage === 'enrolled' && joinedAs(e) !== 'returning') out.joined++
  }
  return out
}

/** Newest first by the stage's date; then grade in school order, then name. */
export function sortForStage<E extends EnrollmentLike>(rows: readonly E[]): E[] {
  const order = sortGradeCodes(rows.map((r) => r.gradeLevel))
  return [...rows].sort((a, b) => {
    const da = stageDate(a) ?? ''
    const db = stageDate(b) ?? ''
    if (da !== db) return db.localeCompare(da)
    const ga = order.indexOf(a.gradeLevel)
    const gb = order.indexOf(b.gradeLevel)
    if (ga !== gb) return ga - gb
    return (a.studentName ?? '').localeCompare(b.studentName ?? '')
  })
}

function dayNumber(iso: string): number {
  return Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000
}

/** Which day of the year's span today is (1-based), and how many days it has; null outside the year. */
export function dayOfYear(start: string | undefined, end: string | undefined, today: string): { day: number; total: number } | null {
  if (!start || !end) return null
  const s = dayNumber(start)
  const e = dayNumber(end)
  const t = dayNumber(today)
  if (!(e >= s) || t < s || t > e) return null
  return { day: t - s + 1, total: e - s + 1 }
}
