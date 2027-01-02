/**
 * The Exams list (design v2 `exams/list`): every exam this year on one
 * lifecycle, Draft, Scheduled, Scoring, Results, Published (R-12). Pure, so
 * each rule is unit-tested.
 *
 * - The date lead is the first day of the exam. Exams ahead or being scored
 *   (Scheduled, Scoring) take the exam layer's fill; the rest are outlined
 *   (CL-8). A draft shows its planned month only.
 * - Each row has a sub line and at most one note line under it.
 */
import type { ExamResponseDto, ExamStatus } from '@aibrains/shared-types'
import { schoolDayOf } from '@edforge/date-utils'
import { resultsBuilt } from './buckets'
import { gradeListLabel } from './grades'
import { mayHaveStopped } from './list-view'
import { stepOf } from './status'

type Translate = (key: string, options?: Record<string, unknown>) => string

/** 0 Draft, 1 Scheduled, 2 Scoring, 3 Results, 4 Published. */
export type ExamStageIndex = 0 | 1 | 2 | 3 | 4

export const STAGE_KEYS = ['draft', 'scheduled', 'scoring', 'results', 'published'] as const
type ExamStageKey = (typeof STAGE_KEYS)[number]

export function stageIndex(status: ExamStatus): ExamStageIndex {
  return Math.min(4, Math.max(0, stepOf(status) - 1)) as ExamStageIndex
}

export interface ExamDates {
  /** "12" */
  day: (iso: string) => string
  /** "February" */
  monthLong: (iso: string) => string
  /** "Feb 12" */
  monthDay: (iso: string) => string
  /** Both days fall in one month of the school's calendar. */
  sameMonth: (a: string, b: string) => boolean
}

export interface ExamRow {
  id: string
  name: string
  stage: ExamStageIndex
  /** The lead's day number; null for a draft. */
  day: string | null
  month: string
  /** The exam layer's fill: ahead or being scored, with a day. */
  filled: boolean
  sub: string
  /** The exam's days where the second line doesn't say them: the printed list adds them. */
  dates: string | null
  note: { text: string; tone: 'warn' | null } | null
}

/** "Grade 9", "Grades 11 and 12", "Grades 8 to 10", or the short list for gaps. */
export function gradesWords(t: Translate, codes: readonly string[] | undefined, label?: (code: string) => string): string {
  const list = [...new Set(codes ?? [])]
  if (list.length === 0) return ''
  const nums = list.map((c) => (/^\d+$/.test(c.trim()) ? Number(c) : NaN))
  if (nums.every((n) => !Number.isNaN(n))) {
    const sorted = [...nums].sort((a, b) => a - b)
    const run = sorted.every((n, i) => i === 0 || n === sorted[i - 1]! + 1)
    if (sorted.length === 1) return t('examsList.grade', { grade: sorted[0] })
    if (sorted.length === 2 && run) return t('examsList.gradesTwo', { from: sorted[0], to: sorted[1] })
    if (run) return t('examsList.gradesRun', { from: sorted[0], to: sorted[sorted.length - 1] })
  }
  return t('examsList.gradesList', { grades: gradeListLabel(list, [], label) })
}

function papers(t: Translate, n: number | undefined): string | null {
  return n && n > 0 ? t('examsList.papers', { count: n }) : null
}

function join(parts: ReadonlyArray<string | null | undefined>): string {
  return parts.filter((p): p is string => !!p).join(' · ')
}

/** "Feb 12 to 22", "Feb 26 to Mar 3", "Feb 12". */
function dateRange(dates: ExamDates, t: Translate, start: string, end: string): string {
  if (!end || end === start) return dates.monthDay(start)
  return t('examsList.range', { from: dates.monthDay(start), to: dates.sameMonth(start, end) ? dates.day(end) : dates.monthDay(end) })
}

export function examRow(exam: ExamResponseDto, t: Translate, dates: ExamDates, today: string): ExamRow {
  const stage = stageIndex(exam.status)
  const grades = gradesWords(t, exam.gradeLevels)
  let sub = ''
  let note: ExamRow['note'] = null
  // A draft or scheduled exam whose last day has passed is not coming up: its row says what to do.
  const overdue = (exam.status === 'draft' || exam.status === 'scheduled') && !!exam.endDate && exam.endDate < today
  if (overdue) note = { text: t('examsList.datesPassed'), tone: 'warn' }
  switch (exam.status) {
    case 'draft':
      sub = grades
        ? join([grades, t('examsList.subDraft', { month: dates.monthLong(exam.startDate) })])
        : t('examsList.subDraftNoGrades', { month: dates.monthLong(exam.startDate) })
      break
    case 'scheduled':
      sub = join([grades, dateRange(dates, t, exam.startDate, exam.endDate), papers(t, exam.papersTotal)])
      break
    case 'in_progress':
      sub = join([grades, papers(t, exam.papersTotal)])
      if (exam.papersTotal) note = { text: t('examsList.scored', { done: exam.papersMarked ?? 0, total: exam.papersTotal }), tone: null }
      break
    case 'closed':
      sub = join([grades, papers(t, exam.papersTotal)])
      note =
        exam.resultGenerationStatus === 'failed' || mayHaveStopped(exam)
          ? { text: t('examsList.resultsFailed'), tone: 'warn' }
          : resultsBuilt(exam)
            ? { text: t('examsList.readyToPublish'), tone: null }
            : { text: t('examsList.resultsPending'), tone: null }
      break
    case 'published': {
      const date = exam.publishedAt ? dates.monthDay(schoolDayOf(exam.publishedAt) ?? '') : ''
      sub = join([
        grades,
        date ? t(grades ? 'examsList.publishedAfterGrades' : 'examsList.publishedOn', { date }) : t('examsList.published'),
        exam.resultCardsPublishedCount ? t('examsList.students', { count: exam.resultCardsPublishedCount }) : null,
      ])
      break
    }
  }
  return {
    id: exam.examId,
    name: exam.examName,
    stage,
    day: exam.status === 'draft' || !exam.startDate ? null : dates.day(exam.startDate),
    month: dates.monthLong(exam.startDate),
    filled: stage <= 2 && exam.status !== 'draft',
    sub,
    dates: (exam.status === 'in_progress' || exam.status === 'closed' || exam.status === 'published') && exam.startDate ? dateRange(dates, t, exam.startDate, exam.endDate) : null,
    note,
  }
}

/** Newest first within the year: coming and current exams by start date, the published below. */
export function sortExams<E extends Pick<ExamResponseDto, 'status' | 'startDate'>>(rows: readonly E[]): E[] {
  return [...rows].sort((a, b) => {
    const da = a.status === 'draft' ? 1 : 0
    const db = b.status === 'draft' ? 1 : 0
    if (da !== db) return da - db
    return b.startDate.localeCompare(a.startDate)
  })
}

export interface StagePreset {
  key: 'all' | ExamStageKey
  count: number
}

/** All N, then every stage with its count, zeros included. */
export function stagePresets(rows: ReadonlyArray<Pick<ExamRow, 'stage'>>): StagePreset[] {
  const counts = [0, 0, 0, 0, 0]
  for (const r of rows) counts[r.stage]!++
  return [{ key: 'all', count: rows.length }, ...STAGE_KEYS.map((key, i) => ({ key, count: counts[i]! }))]
}

export function inPreset(row: Pick<ExamRow, 'stage'>, key: StagePreset['key']): boolean {
  return key === 'all' || STAGE_KEYS[row.stage] === key
}

/** The next exam a leader is shown: the soonest scheduled one starting today or later. */
export function nextExam<E extends Pick<ExamResponseDto, 'status' | 'startDate'>>(rows: readonly E[], today: string): E | null {
  return [...rows].filter((e) => e.status === 'scheduled' && e.startDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ?? null
}
