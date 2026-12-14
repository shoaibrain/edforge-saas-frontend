/**
 * Result-card figures (plan §5.3.6). The UI shows the server's grades and
 * never recomputes them; these only count and describe what the cards say.
 */
import type { ResultCardResponseDto } from '@aibrains/shared-types'

export type Scheme = 'letter_gpa' | 'division'

type CourseScore = ResultCardResponseDto['courseScores'][number]

/** A subject graded NG: the policy's terminal-fail row, or not graded at all (absent). */
export function isNgScore(c: CourseScore): boolean {
  return !!c.isTerminalFail || !!c.notGraded || c.grade?.toUpperCase() === 'NG'
}

export function ngSubjects(card: Pick<ResultCardResponseDto, 'courseScores'>): CourseScore[] {
  return card.courseScores.filter(isNgScore)
}

/** Whether the card failed a subject: an NG on letter schemes, a fail on division schemes. */
export function failedSubject(card: ResultCardResponseDto, scheme: Scheme): boolean {
  if (scheme === 'division') return card.result === 'fail' || card.courseScores.some((c) => c.pass === false || isNgScore(c))
  return ngSubjects(card).length > 0
}

export interface CardStats {
  total: number
  gradedAll: number
  withNg: number
  /** Average GPA of students without an NG (letter schemes). */
  avgGpa: number | null
  /** Average percentage of students who passed every subject (division schemes). */
  avgPct: number | null
  noRemark: number
  published: number
}

/** Figures over the full set, or null when the set is incomplete (more than the cap). */
export function cardStats(cards: readonly ResultCardResponseDto[] | null, scheme: Scheme): CardStats | null {
  if (!cards) return null
  const failed = cards.filter((c) => failedSubject(c, scheme))
  const passed = cards.filter((c) => !failedSubject(c, scheme))
  const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null)
  return {
    total: cards.length,
    gradedAll: passed.length,
    withNg: failed.length,
    avgGpa: scheme === 'letter_gpa' ? mean(passed.map((c) => c.termGpa)) : null,
    avgPct: scheme === 'division' ? mean(passed.map((c) => c.percentage).filter((p): p is number => p != null)) : null,
    noRemark: cards.filter((c) => !c.classTeacherRemark?.trim()).length,
    published: cards.filter((c) => c.status === 'published').length,
  }
}

export interface CardLine {
  courseId: string
  name: string
  /** "Theory 52 · Practical 20" for split papers. */
  parts: Array<{ code: string; label: string; obtained: number; pass: boolean }>
  marks: number
  max: number
  grade: string
  ng: boolean
  absent: boolean
}

export function cardLines(card: Pick<ResultCardResponseDto, 'courseScores'>): CardLine[] {
  return card.courseScores.map((c) => ({
    courseId: c.courseId,
    name: c.courseName ?? c.courseId,
    parts: (c.components ?? []).map((p) => ({ code: p.code, label: p.label ?? p.code, obtained: p.obtained, pass: p.pass })),
    marks: c.rawScore,
    max: c.maxMarks,
    grade: c.notGraded ? 'AB' : c.grade,
    ng: isNgScore(c),
    absent: !!c.notGraded,
  }))
}

/** Why a subject is NG, for the quick-look callout: absent, or a part below its pass mark. */
export function ngReason(c: CourseScore): { key: 'absent' } | { key: 'part'; part: string; obtained: number; pass: number } | { key: 'below' } {
  if (c.notGraded) return { key: 'absent' }
  const part = (c.components ?? []).find((p) => !p.pass)
  if (part) return { key: 'part', part: part.label ?? part.code, obtained: part.obtained, pass: part.passMarks }
  return { key: 'below' }
}

/** Client sort by position; unranked last. */
export function byPosition(a: ResultCardResponseDto, b: ResultCardResponseDto): number {
  const ra = a.classRank ?? Number.POSITIVE_INFINITY
  const rb = b.classRank ?? Number.POSITIVE_INFINITY
  return ra - rb || a.studentIdentity?.legalName?.localeCompare(b.studentIdentity?.legalName ?? '') || 0
}
