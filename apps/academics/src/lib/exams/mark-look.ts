/**
 * What the mark ledger reads off the marks as they go in (AC-10): the exam
 * before this one, a mark far below the same student's last term (the "7 or
 * 70?" catch), and the lead part's spread as one dot per student with its
 * middle mark.
 */
import type { ExamComponentDto, ExamCourseResponseDto, ExamResponseDto, ExamScoreResponseDto } from '@aibrains/shared-types'

/** The last closed or published exam of the year before this one that covered the grade; the same kind first. */
export function previousExam(exams: readonly ExamResponseDto[], exam: ExamResponseDto, grade: string): ExamResponseDto | null {
  const before = exams.filter(
    (e) => e.examId !== exam.examId && (e.status === 'closed' || e.status === 'published') && e.endDate < exam.startDate && (!e.gradeLevels?.length || e.gradeLevels.includes(grade)),
  )
  const latest = (list: readonly ExamResponseDto[]) => [...list].sort((a, b) => b.endDate.localeCompare(a.endDate))[0] ?? null
  return latest(before.filter((e) => e.examType === exam.examType)) ?? latest(before)
}

/** A paper's lead part (the first, Theory), or the whole paper when it has no parts. */
export function leadPart(paper: Pick<ExamCourseResponseDto, 'maxMarks' | 'passingMarks' | 'components'>): ExamComponentDto & { whole: boolean } {
  const first = paper.components?.[0]
  return first ? { ...first, whole: false } : { code: '', label: undefined, fullMarks: paper.maxMarks, passMarks: paper.passingMarks, whole: true }
}

/**
 * Last term's mark on the lead part, on this paper's scale (a part out of 75
 * against last term's same part, or its share of the whole paper).
 */
export function lastTermOnPart(score: ExamScoreResponseDto | undefined, lastPaper: Pick<ExamCourseResponseDto, 'maxMarks' | 'components'>, part: { code: string; fullMarks: number; whole: boolean }): number | null {
  if (!score || score.notTaking) return null
  const old = part.whole ? undefined : lastPaper.components?.find((c) => c.code === part.code)
  const value = old ? score.componentScores?.[part.code] : score.rawScore
  const full = old ? old.fullMarks : lastPaper.maxMarks
  if (value == null || !full) return null
  return Math.round((value / full) * part.fullMarks)
}

/**
 * A mark far under last term's: a third of it or less, where last term was at
 * least 40%. `tenfold` is the mark with a missing 0 when that still fits the part.
 */
export function typoCatch(value: number | null, last: number | null, full: number): { last: number; tenfold: number | null } | null {
  if (value === null || last === null || full <= 0) return null
  if (value * 3 >= last || last < full * 0.4) return null
  const tenfold = value * 10
  return { last, tenfold: tenfold <= full && tenfold > 0 ? tenfold : null }
}

/** The middle mark (the lower middle on an even count), or null with no marks. */
export function middleMark(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? null
}

/** One column of dots per fifteenth of the part's range. */
export const SHAPE_BINS = 15

export function shapeBin(value: number, full: number): number {
  return Math.max(0, Math.min(SHAPE_BINS - 1, Math.floor((value / full) * SHAPE_BINS)))
}
