/**
 * "Marks by grade" on a phone (#717 plan §4 B4, E2): each exam grade with the
 * papers that grade sits (course grades ∩ exam grades) and how many of them
 * have every mark in. Papers whose course gives no grade are returned apart,
 * so the page lists them flat.
 */
import type { PaperProgress } from '../../hooks/useExamDetail'

export interface GradeMarks {
  grade: string
  done: number
  total: number
}

type Paper = Pick<PaperProgress, 'courseId' | 'marked' | 'expected'>

export function paperDone(p: Pick<PaperProgress, 'marked' | 'expected'>): boolean {
  return p.expected !== null && p.expected > 0 && p.marked >= p.expected
}

export function marksByGrade(
  papers: readonly Paper[],
  courseGrades: (courseId: string) => readonly string[] | undefined,
  examGrades: readonly string[],
  order: readonly string[],
): { grades: GradeMarks[]; ungraded: Paper[] } {
  const byGrade = new Map<string, GradeMarks>()
  const ungraded: Paper[] = []
  for (const p of papers) {
    const cg = courseGrades(p.courseId)
    const sitting = cg?.length ? examGrades.filter((g) => cg.includes(g)) : []
    if (sitting.length === 0) {
      ungraded.push(p)
      continue
    }
    for (const g of sitting) {
      const row = byGrade.get(g) ?? { grade: g, done: 0, total: 0 }
      row.total += 1
      if (paperDone(p)) row.done += 1
      byGrade.set(g, row)
    }
  }
  const rank = (g: string) => (order.indexOf(g) === -1 ? order.length : order.indexOf(g))
  return { grades: [...byGrade.values()].sort((a, b) => rank(a.grade) - rank(b.grade)), ungraded }
}

/** The grade with the smallest share of papers in, among those not finished; null when every grade is done. */
export function furthestBehind(grades: readonly GradeMarks[]): GradeMarks | null {
  let worst: GradeMarks | null = null
  for (const g of grades) {
    if (g.done >= g.total) continue
    if (!worst || g.done / g.total < worst.done / worst.total) worst = g
  }
  return worst
}
