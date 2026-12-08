/**
 * The Academics overview's rollups (Round 4, Anchor 2): pure functions over
 * reads the page already makes.
 *
 * - `gradeRollup`: one row per grade in the school's grade order, with the
 *   year's enrolment (`dashboard/overview`) and today's attendance
 *   (`attendance/overview` `todaySummary.byGradeLevel`). It replaces the
 *   per-classroom picture strip, whose grade was guessed from a classroom's
 *   name; a figure the server does not send is null, never 0;
 * - `termProgress`: how far through the current term (or the year) today is;
 * - `examPipeline`: the year's exams by stage, draft → under way → results
 *   built → published, with the ones ready to publish named apart.
 */
import type { GradingPeriodResponseDto } from '@aibrains/shared-types'
import { sortGradeCodes } from '../../schemas/course.form'
import { resultsBuilt } from '../exams/buckets'

export interface GradeTodayTally {
  total: number
  present: number
  absent: number
  recordedCount?: number
}

export interface GradeRollupRow {
  grade: string
  /** Students enrolled this year; null when the reader may not see enrolment or the grade is not counted. */
  enrolled: number | null
  /** Today: marked, present and absent; null when the day's summary does not count the grade. */
  today: { marked: number | null; present: number; absent: number } | null
}

export function gradeRollup(enrolled: Readonly<Record<string, number>> | null, today: Readonly<Record<string, GradeTodayTally>> | null | undefined): GradeRollupRow[] {
  const grades = sortGradeCodes([...Object.keys(enrolled ?? {}), ...Object.keys(today ?? {})].filter(Boolean))
  return grades
    .map((grade): GradeRollupRow => {
      const e = enrolled?.[grade]
      const t = today?.[grade]
      return {
        grade,
        enrolled: typeof e === 'number' && Number.isFinite(e) ? e : null,
        today: t && Number.isFinite(t.present) && Number.isFinite(t.absent)
          ? { marked: typeof t.recordedCount === 'number' ? t.recordedCount : null, present: t.present, absent: t.absent }
          : null,
      }
    })
    .filter((r) => (r.enrolled ?? 0) > 0 || (r.today !== null && r.today.present + r.today.absent > 0))
}

export interface TermProgress {
  name: string
  start: string
  end: string
  /** Days gone, of the term's days, today counted. */
  day: number
  days: number
}

const utc = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`)
const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86_400_000)

/** The term today falls in, and how far through it today is; null outside every term or when no term has dates. */
export function termProgress(periods: readonly Pick<GradingPeriodResponseDto, 'name' | 'startDate' | 'endDate'>[] | undefined, today: string): TermProgress | null {
  const now = (periods ?? []).find((p) => p.startDate && p.endDate && p.startDate.slice(0, 10) <= today && today <= p.endDate.slice(0, 10))
  if (!now) return null
  const start = now.startDate.slice(0, 10)
  const end = now.endDate.slice(0, 10)
  const days = daysBetween(start, end) + 1
  if (!(days > 0)) return null
  return { name: now.name, start, end, day: Math.min(days, daysBetween(start, today) + 1), days }
}

export type ExamStage = 'draft' | 'underWay' | 'built' | 'published'

export interface ExamPipeline {
  stages: Record<ExamStage, number>
  /** Exams with results built and cards still to publish (from the exam buckets). */
  ready: number
  total: number
}

/** The year's exams by stage; `ready` is the bucket count the band and the Exams list already show. */
export function examPipeline(exams: readonly { status: string; resultGenerationStatus?: string | null }[], ready: number): ExamPipeline {
  const stages: Record<ExamStage, number> = { draft: 0, underWay: 0, built: 0, published: 0 }
  for (const e of exams) {
    if (e.status === 'published') stages.published += 1
    else if (e.status === 'draft') stages.draft += 1
    else if (resultsBuilt(e as never)) stages.built += 1
    else stages.underWay += 1
  }
  return { stages, ready, total: exams.length }
}
