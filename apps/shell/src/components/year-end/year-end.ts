import { ORDERED_GRADES, getGradeLevelLabel, type PromotionDecision } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import type { EvaluationResult } from './year-end.service'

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

/** The grade after this one at this school; none for the top grade. */
export function nextGrade(grades: readonly string[], grade: string): string | null {
  const i = grades.indexOf(grade)
  return i >= 0 && i < grades.length - 1 ? grades[i + 1] : null
}

export function gradeLabel(code: string, t: Translate): string {
  return /^\d+$/.test(code) ? t('yearEnd.grade', { grade: String(Number(code)) }) : getGradeLevelLabel(code)
}

/** The suggestion as a decision staff can apply: the top grade graduates, a conditional pass moves up. */
export function startingDecision(result: EvaluationResult, hasNext: boolean): YearEndDecision {
  if (result.suggestedDecision === 'retained') return 'retained'
  if (result.suggestedDecision === 'graduated' || !hasNext) return 'graduated'
  return 'promoted'
}

/** Why the evaluator suggests what it does, one line per reason. */
export function reasonLines(result: EvaluationResult, t: Translate): string[] {
  const { details } = result
  if (result.retainedReasons.length === 0) {
    return [
      details.attendancePct === null
        ? t('yearEnd.promote.reason.passedNoAttendance')
        : t('yearEnd.promote.reason.passed', { pct: Math.round(details.attendancePct) }),
    ]
  }
  return result.retainedReasons.map((reason) => {
    switch (reason) {
      case 'subject_failure':
        return t('yearEnd.promote.reason.subjects', { count: details.overallFailedSubjects, pass: details.passingThresholdPct })
      case 'attendance_failure':
        return t('yearEnd.promote.reason.attendance', { pct: Math.round(details.attendancePct ?? 0), min: details.minAttendancePct })
      case 'subjects_required_missing':
        return t('yearEnd.promote.reason.required')
      case 'no_terminal_card':
        return t('yearEnd.promote.reason.noResult')
      case 'attendance_unavailable':
        return t('yearEnd.promote.reason.noAttendance')
    }
  })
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
