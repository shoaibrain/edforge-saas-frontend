/**
 * The classroom stream's score cards, from the section gradebook: one per
 * assessment that has at least one score, at the time its last score came in.
 * A student without a score is named; an excused one is not counted.
 */

export interface ScoredAssignment {
  assignmentId?: string
  assignmentName: string
  possiblePoints: number
  earnedPoints?: number | null
  gradedAt?: string
  isExcused?: boolean
  isMissing?: boolean
  isDropped?: boolean
}

export interface ScoreCardData {
  assignmentId: string
  name: string
  possible: number
  at: string
  scores: number[]
  total: number
  missing: string[]
  average: number
  previous?: { name: string; average: number }
}

export function scoreCards(
  grades: readonly { studentId: string; assignments?: readonly ScoredAssignment[] }[],
  roster: readonly { studentId: string; studentName?: string }[],
): ScoreCardData[] {
  const marks = new Map<string, Map<string, ScoredAssignment>>()
  for (const grade of grades) {
    for (const a of grade.assignments ?? []) {
      if (!a.assignmentId || a.isDropped) continue
      const byStudent = marks.get(a.assignmentId) ?? new Map<string, ScoredAssignment>()
      byStudent.set(grade.studentId, a)
      marks.set(a.assignmentId, byStudent)
    }
  }
  const cards: ScoreCardData[] = []
  for (const [assignmentId, byStudent] of marks) {
    const scores: number[] = []
    const missing: string[] = []
    let at = ''
    for (const student of roster) {
      const a = byStudent.get(student.studentId)
      if (a?.isExcused) continue
      if (!a || a.earnedPoints === undefined || a.earnedPoints === null || a.isMissing) {
        missing.push(student.studentName?.trim() || student.studentId)
        continue
      }
      scores.push(a.earnedPoints)
      if (a.gradedAt && a.gradedAt > at) at = a.gradedAt
    }
    if (!scores.length || !at) continue
    const first = byStudent.values().next().value!
    cards.push({
      assignmentId,
      name: first.assignmentName,
      possible: first.possiblePoints,
      at,
      scores,
      total: scores.length + missing.length,
      missing,
      average: Math.round((scores.reduce((sum, v) => sum + v, 0) / scores.length) * 10) / 10,
    })
  }
  cards.sort((a, b) => b.at.localeCompare(a.at))
  return cards.map((card, i) => {
    const before = cards.slice(i + 1).find((c) => c.possible === card.possible)
    return before ? { ...card, previous: { name: before.name, average: before.average } } : card
  })
}
