/**
 * The class list behind the Roster PDF page: who is on it, in what order,
 * and the file's name. The server renders the PDF itself
 * (shoaibrain/edforge#1246, item 5).
 */
import { gradeRank } from './people-insights'

export type RosterOrder = 'name' | 'studentId' | 'grade'

export interface RosterEntry {
  studentId: string
  name: string
  number: string
  grade: string
}

export function rosterRows(
  students: ReadonlyArray<{ studentId: string; studentName?: string; studentNumber?: string; currentGradeLevel?: string }>,
  opts: { only?: ReadonlySet<string> | null; order: RosterOrder },
): RosterEntry[] {
  const rows = students
    .filter((s) => !opts.only || opts.only.has(s.studentId))
    .map((s) => ({
      studentId: s.studentId,
      name: s.studentName?.trim() || s.studentNumber || s.studentId,
      number: s.studentNumber ?? '',
      grade: s.currentGradeLevel ?? '',
    }))
  const byName = (a: RosterEntry, b: RosterEntry) => a.name.localeCompare(b.name)
  switch (opts.order) {
    case 'studentId':
      return rows.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }) || byName(a, b))
    case 'grade':
      return rows.sort((a, b) => gradeRank(a.grade) - gradeRank(b.grade) || a.grade.localeCompare(b.grade) || byName(a, b))
    default:
      return rows.sort(byName)
  }
}

/** "Grade-6-English-A_class-list_2083-08-02.pdf", dated in the school's calendar. */
export function rosterFileName(title: string, schoolDay: string): string {
  const slug = title.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'classroom'
  return `${slug}_class-list_${schoolDay.replace(/\//g, '-')}.pdf`
}
