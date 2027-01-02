import { ORDERED_GRADES, getGradeLevelLabel, type PromotionDecision } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import type { EvaluationResult } from './year-end.service'

export interface YearOption {
  id: string
  name: string
  status: string
  startDate?: string
  endDate?: string
}

export type Translate = (key: string, values?: Record<string, unknown>) => string

/** The decisions staff choose between at year end. */
export type YearEndDecision = Extract<PromotionDecision, 'promoted' | 'retained' | 'graduated'>

/** The school's grades in ladder order; codes outside the catalog keep their place at the end. */
export function orderGrades(grades: readonly string[]): string[] {
  const rank = (g: string) => {
    const i = (ORDERED_GRADES as readonly string[]).indexOf(g.toUpperCase())
    return i === -1 ? ORDERED_GRADES.length : i
  }
  return [...new Set(grades)].sort((a, b) => rank(a) - rank(b))
}

/**
 * The years students can move up into, by start date: those starting after
 * the closed year ends, else after it starts (`widened`), as the dates allow.
 */
export function targetYears(fromYear: YearOption, years: readonly YearOption[]): { targets: YearOption[]; widened: boolean } {
  const open = years.filter((y) => y.id !== fromYear.id && y.status !== 'completed')
  const startsAfter = (date: string | undefined) => (date ? open.filter((y) => !!y.startDate && y.startDate > date) : [])
  const byStart = (list: YearOption[]) => [...list].sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''))
  const afterEnd = startsAfter(fromYear.endDate)
  if (afterEnd.length > 0) return { targets: byStart(afterEnd), widened: false }
  const afterStart = startsAfter(fromYear.startDate)
  if (afterStart.length > 0) return { targets: byStart(afterStart), widened: true }
  return { targets: fromYear.endDate || fromYear.startDate ? [] : byStart(open), widened: false }
}

/** The grade after this one at this school; none for the top grade. */
export function nextGrade(grades: readonly string[], grade: string): string | null {
  const i = grades.indexOf(grade)
  return i >= 0 && i < grades.length - 1 ? grades[i + 1] : null
}

export function gradeLabel(code: string, t: Translate): string {
  return /^\d+$/.test(code) ? t('yearEnd.grade', { grade: String(Number(code)) }) : getGradeLevelLabel(code)
}

/**
 * The suggestion as a decision staff can apply: the top grade graduates, a
 * conditional pass moves up. A student with no results yet has none: the
 * server suggests Repeat only because there is nothing to judge, so staff choose.
 */
export function startingDecision(result: EvaluationResult, hasNext: boolean): YearEndDecision | null {
  if (hasNoResults(result)) return null
  if (result.suggestedDecision === 'retained') return 'retained'
  if (result.suggestedDecision === 'graduated' || !hasNext) return 'graduated'
  return 'promoted'
}

export function hasNoResults(result: EvaluationResult): boolean {
  return result.retainedReasons.includes('no_terminal_card')
}

// The evaluator sends `null` when no day has a mark; 0 is a real 0%.
function attendanceRecorded(pct: number | null): pct is number {
  return pct !== null
}

/** Why the evaluator suggests what it does, one line per reason. */
export function reasonLines(result: EvaluationResult, t: Translate): string[] {
  const pct = result.details.attendancePct
  const recorded = attendanceRecorded(pct)
  if (result.retainedReasons.length === 0) {
    return [recorded ? t('yearEnd.promote.reason.passed', { pct: Math.round(pct) }) : t('yearEnd.promote.reason.passedNoAttendance')]
  }
  if (hasNoResults(result)) {
    return [t('yearEnd.promote.reason.noResult'), recorded ? t('yearEnd.promote.reason.attendanceOnly', { pct: Math.round(pct) }) : t('yearEnd.promote.reason.noAttendance')]
  }
  const lines = result.retainedReasons.map((reason) => {
    switch (reason) {
      case 'subject_failure':
        return t('yearEnd.promote.reason.subjects', { count: result.details.overallFailedSubjects, pass: result.details.passingThresholdPct })
      case 'attendance_failure':
        return recorded
          ? t('yearEnd.promote.reason.attendance', { pct: Math.round(pct), min: result.details.minAttendancePct })
          : t('yearEnd.promote.reason.noAttendance')
      case 'subjects_required_missing':
        return t('yearEnd.promote.reason.required')
      case 'below_pass_mark':
        return t('yearEnd.promote.reason.belowPassMark', { pass: result.details.passingThresholdPct })
      case 'no_terminal_card':
        return t('yearEnd.promote.reason.noResult')
      case 'attendance_unavailable':
        return t('yearEnd.promote.reason.noAttendance')
    }
  })
  return [...new Set(lines)]
}

export interface CommitFailureView {
  enrollmentId: string
  text: string
  /** Sending the same decision again may succeed. */
  retry: boolean
}

/** A refused decision in plain words, from the reasons the commit reports. */
export function commitFailure(failure: { enrollmentId: string; reason: string }, t: Translate): CommitFailureView {
  const reason = failure.reason
  const view = (key: string, retry: boolean) => ({ enrollmentId: failure.enrollmentId, text: t(`yearEnd.promote.failure.${key}`), retry })
  if (reason.includes('already has an enrollment in the target year')) return view('nextYearExists', false)
  if (reason.includes('already has a decision')) return view('changed', false)
  if (reason.includes('promote before closing the year')) return view('closed', false)
  if (reason.includes('has already ended')) return view('ended', false)
  if (reason.includes('enrollment not found')) return view('notFound', false)
  if (reason.includes('retry')) return view('transient', true)
  return { enrollmentId: failure.enrollmentId, text: reason, retry: false }
}

/** A refused year-end request in plain words. */
export function yearEndRefusal(err: unknown, t: Translate): string {
  const { status, message } = readApiError(err)
  if (status === 403) return t('yearEnd.refusal.role')
  if (status === 404) return t('yearEnd.refusal.notFound')
  if (status === 400) return message
  return t('yearEnd.refusal.failed')
}
