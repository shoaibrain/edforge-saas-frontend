/**
 * How the phone names a class (#756 §6.2, boards A2, A5, A6): a grade section
 * is "7 B" or "Nursery A"; a teacher's class is "Class 7 B · Science". A
 * classroom whose course has no grade keeps its own name.
 */
import type { GradeSection } from '../../../lib/grade-sections'
import { gradeName } from '../curriculum/labels'

type Translate = (key: string, options?: Record<string, unknown>) => string

const numeric = (grade: string) => /^\d+$/.test(grade)

/** A grade section's name: "7 B", "Nursery A". */
export function sectionName(s: Pick<GradeSection, 'grade' | 'letter' | 'title'>, t: Translate, formatNumber: (n: number) => string): string {
  if (!s.grade) return s.title ?? ''
  const grade = numeric(s.grade) ? formatNumber(Number(s.grade)) : gradeName(s.grade, t)
  return s.letter ? t('phoneLists.classes.section', { grade, letter: s.letter }) : grade
}

/** A class as its teacher reads it: "Class 7 B", with its subject when given ("Class 7 B · Science"). */
export function className(
  r: { grade: string; letter: string; title: string; subject?: string },
  t: Translate,
  formatNumber: (n: number) => string,
): string {
  if (!r.grade) return r.title
  const name = sectionName({ grade: r.grade, letter: r.letter }, t, formatNumber)
  const label = numeric(r.grade) ? t('phoneLists.classes.classOf', { name }) : name
  return r.subject ? t('phoneLists.classes.withSubject', { name: label, subject: r.subject }) : label
}
