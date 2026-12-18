/**
 * The result sheet's rows (AC-13, sheet S-5): one per student's card, with
 * the server's GPA and grade, the lowest subject, how many subjects failed,
 * and the subjects classmates in the same grade have a mark for and this
 * student does not. Nothing here ranks or regrades: the figures are the card's.
 */
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import type { Scheme } from './cards'

export interface ResultRow {
  id: string
  card: ResultCardResponseDto
  name: string
  grade: string
  gpa: number
  letter: string
  lowest: { subject: string; marks: number } | null
  failed: number
  /** Subjects of the student's grade with no mark on the card. */
  missing: string[]
  remark: string
}

export type ResultPreset = 'failed' | 'incomplete' | 'top'

const TOP = 10

function failedOf(c: ResultCardResponseDto['courseScores'][number], scheme: Scheme): boolean {
  if (c.notGraded) return true
  return scheme === 'division' ? c.pass === false : c.isPassing === false
}

export function resultRows(cards: readonly ResultCardResponseDto[], scheme: Scheme): ResultRow[] {
  const subjects = new Map<string, Map<string, string>>()
  for (const c of cards) {
    const g = c.studentIdentity?.gradeLevel ?? ''
    const of = subjects.get(g) ?? new Map<string, string>()
    for (const s of c.courseScores) of.set(s.courseId, s.courseName ?? s.courseId)
    subjects.set(g, of)
  }
  return cards.map((card) => {
    const grade = card.studentIdentity?.gradeLevel ?? ''
    const scored = card.courseScores.filter((s) => !s.notGraded)
    const lowest = scored.reduce<ResultCardResponseDto['courseScores'][number] | null>(
      (lo, s) => (!lo || s.rawScore / (s.maxMarks || 1) < lo.rawScore / (lo.maxMarks || 1) ? s : lo),
      null,
    )
    const marked = new Set(card.courseScores.map((s) => s.courseId))
    const missing = [...(subjects.get(grade) ?? [])].filter(([id]) => !marked.has(id)).map(([, name]) => name)
    return {
      id: card.cardId,
      card,
      name: card.studentIdentity?.legalName ?? '',
      grade,
      gpa: card.termGpa,
      letter: card.overallGrade,
      lowest: lowest ? { subject: lowest.courseName ?? lowest.courseId, marks: lowest.rawScore } : null,
      failed: card.courseScores.filter((s) => failedOf(s, scheme)).length,
      missing,
      remark: card.classTeacherRemark?.trim() ?? '',
    }
  })
}

/** Rows a preset keeps; Top 10 is the ten highest GPAs with every mark in. */
export function presetRows(rows: readonly ResultRow[], preset: string | undefined): ResultRow[] {
  if (preset === 'failed') return rows.filter((r) => r.failed > 0)
  if (preset === 'incomplete') return rows.filter((r) => r.missing.length > 0)
  if (preset === 'top') return rows.filter((r) => r.missing.length === 0).sort((a, b) => b.gpa - a.gpa).slice(0, TOP)
  return [...rows]
}

export interface ResultFacts {
  students: number
  marksIn: number
  marksDue: number
  /** Each missing subject and how many students lack it. */
  missing: Array<{ subject: string; students: number }>
}

export function resultFacts(rows: readonly ResultRow[]): ResultFacts {
  const missing = new Map<string, number>()
  let marksIn = 0
  for (const r of rows) {
    marksIn += r.card.courseScores.filter((s) => !s.notGraded).length
    for (const m of r.missing) missing.set(m, (missing.get(m) ?? 0) + 1)
  }
  const gaps = [...missing].map(([subject, students]) => ({ subject, students }))
  return { students: rows.length, marksIn, marksDue: marksIn + gaps.reduce((n, g) => n + g.students, 0), missing: gaps }
}
