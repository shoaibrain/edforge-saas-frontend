/**
 * The Exams list (AC-11, table sheet S-3): the five-step lifecycle each exam
 * sits on, the order the year reads in, the preset counts and the next exam.
 * Every figure on the page comes from the year's exam list.
 */
import type { ExamResponseDto, ExamStatus } from '@aibrains/shared-types'
import { adMonthShort, bsMonthName, bsOf, localDigits } from '@edforge/date-utils'
import { gradeNumber } from '../school/curriculum'
import { resultsBuilt } from './buckets'
import { EXAM_STATUSES } from './status'
import { daysFrom } from './dates'

/** Draft, Scheduled, Marking, Results, Published: the API's statuses in their order. */
export const STAGES: readonly ExamStatus[] = EXAM_STATUSES

export function stageIndex(status: ExamStatus): number {
  return Math.max(0, STAGES.indexOf(status))
}

/** Preset counts by status, `''` for All; they add up. */
export function stageCounts(exams: readonly Pick<ExamResponseDto, 'status'>[]): Record<string, number> {
  const out: Record<string, number> = { '': exams.length }
  for (const s of STAGES) out[s] = exams.filter((e) => e.status === s).length
  return out
}

/**
 * The year as it reads: what starts next first, then the exams in marking and
 * results (latest first, results before marking), then the published ones
 * (latest first), then drafts by their planned date.
 */
export function orderExams<E extends Pick<ExamResponseDto, 'status' | 'startDate' | 'examName'>>(exams: readonly E[]): E[] {
  const band = (e: E) => (e.status === 'scheduled' ? 0 : e.status === 'closed' || e.status === 'in_progress' ? 1 : e.status === 'published' ? 2 : 3)
  return [...exams].sort((a, b) => {
    const d = band(a) - band(b)
    if (d !== 0) return d
    const k = band(a)
    const byDate = k === 0 || k === 3 ? a.startDate.localeCompare(b.startDate) : b.startDate.localeCompare(a.startDate)
    if (byDate !== 0) return byDate
    if (k === 1 && a.status !== b.status) return a.status === 'closed' ? -1 : 1
    return a.examName.localeCompare(b.examName)
  })
}

/** The next exam to start: scheduled or planned, starting today or later, the soonest. */
export function nextExam<E extends Pick<ExamResponseDto, 'status' | 'startDate' | 'examName'>>(exams: readonly E[], today: string): E | undefined {
  return [...exams]
    .filter((e) => (e.status === 'scheduled' || e.status === 'draft') && e.startDate >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.examName.localeCompare(b.examName))[0]
}

export function daysUntil(start: string, today: string): number {
  return Math.max(0, daysFrom(today, start))
}

export type ResultsState = 'ready' | 'building' | 'failed' | 'published' | null

export function resultsState(exam: Pick<ExamResponseDto, 'status' | 'resultGenerationStatus'>): ResultsState {
  if (exam.status === 'published') return 'published'
  if (exam.status !== 'closed') return null
  if (exam.resultGenerationStatus === 'failed') return 'failed'
  return resultsBuilt(exam) ? 'ready' : 'building'
}

/** Marks the signed-in teacher still owes on an exam in marking (`marksLeft` covers their own sections). */
export function owesMarks(exam: Pick<ExamResponseDto, 'status' | 'marksLeft'>): boolean {
  return exam.status === 'in_progress' && typeof exam.marksLeft === 'number' && exam.marksLeft > 0
}

export type GradeSpan =
  | { kind: 'none' }
  | { kind: 'one'; grade: string }
  | { kind: 'pair'; a: string; b: string }
  | { kind: 'range'; from: string; to: string }
  | { kind: 'list'; grades: string[] }

/**
 * The grades an exam is sat by, as words take them: "Grade 9", "Grades 9 and
 * 10", "Grades 1 to 5", or a list when they do not run on.
 */
export function gradeSpan(codes: readonly string[], order: readonly string[], label: (code: string) => string): GradeSpan {
  const rank = new Map(order.map((c, i) => [c, i]))
  const sorted = [...new Set(codes)].sort((a, b) => (rank.get(a) ?? 1e6 + (gradeNumber(a) ?? 0)) - (rank.get(b) ?? 1e6 + (gradeNumber(b) ?? 0)) || a.localeCompare(b))
  const names = sorted.map((c) => (String(gradeNumber(c)) === c.trim() ? c.trim() : label(c)))
  if (sorted.length === 0) return { kind: 'none' }
  if (sorted.length === 1) return { kind: 'one', grade: names[0]! }
  if (sorted.length === 2) return { kind: 'pair', a: names[0]!, b: names[1]! }
  const nums = sorted.map((c) => (String(gradeNumber(c)) === c.trim() ? gradeNumber(c) : null))
  const runs = nums.every((n, i) => n !== null && (i === 0 || n === nums[i - 1]! + 1))
  if (runs) return { kind: 'range', from: names[0]!, to: names[names.length - 1]! }
  return { kind: 'list', grades: names }
}

export interface DayParts {
  day: string
  month: string
}

/** The day and month of an ISO day in the school's calendar and the UI language. */
export function dayParts(iso: string, calendar: string | null | undefined, lang: string): DayParts {
  const bs = calendar === 'bikram_sambat' ? bsOf(iso) : null
  if (bs) return { day: localDigits(bs.day, lang), month: bsMonthName(bs.month, lang) }
  const [, m, d] = iso.split('-').map(Number)
  return { day: localDigits(d ?? 0, lang), month: adMonthShort(m ?? 1, lang) }
}
