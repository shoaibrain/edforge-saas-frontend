/** Courses down, grades across: who teaches each course in each grade. */
import { namedGrade } from '../grade-sections'

export interface GridCourse {
  courseId: string
  courseName: string
  courseCode?: string | null
  gradeLevels?: readonly string[]
  isActive?: boolean
}

export interface GridSection {
  courseId?: string
  gradeLevel?: string
  sectionNumber?: string
  courseName?: string
  sectionName?: string
  primaryTeacherName?: string
}

export type GridCell =
  | { kind: 'none' }
  | { kind: 'vacant' }
  | { kind: 'one'; teacher: string }
  | { kind: 'split'; lines: { sections: string[]; teacher: string | null }[] }

/** The classroom's grade, as the server reads it: its own, else its course's, else the one its number names. */
function gradeOf(section: GridSection, course: GridCourse): string {
  if (section.gradeLevel) return section.gradeLevel
  return namedGrade(section.sectionNumber ?? '', course.gradeLevels ?? [], section.courseName)
}

export function gridCell(course: GridCourse, grade: string, sections: readonly GridSection[]): GridCell {
  const here = sections.filter((s) => s.courseId === course.courseId && gradeOf(s, course) === grade)
  if (here.length === 0) return course.gradeLevels?.includes(grade) ? { kind: 'vacant' } : { kind: 'none' }
  const byTeacher = new Map<string | null, string[]>()
  for (const s of here) {
    const teacher = s.primaryTeacherName || null
    byTeacher.set(teacher, [...(byTeacher.get(teacher) ?? []), s.sectionName ?? ''])
  }
  const lines = [...byTeacher].map(([teacher, names]) => ({ teacher, sections: names.filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) }))
  if (lines.length > 1) return { kind: 'split', lines: lines.sort((a, b) => (a.sections[0] ?? '').localeCompare(b.sections[0] ?? '', undefined, { numeric: true })) }
  return lines[0]!.teacher ? { kind: 'one', teacher: lines[0]!.teacher } : { kind: 'vacant' }
}

/** The school's grades in runs of five, keeping only runs some course reaches. */
export function gradeRuns(grades: readonly string[], courses: readonly GridCourse[]): string[][] {
  const used = grades.filter((g) => courses.some((c) => c.gradeLevels?.includes(g)))
  const runs: string[][] = []
  for (let end = used.length; end > 0; end -= 5) runs.unshift(used.slice(Math.max(0, end - 5), end))
  return runs
}

export function vacancies(courses: readonly GridCourse[], grades: readonly string[], sections: readonly GridSection[]): number {
  return courses.reduce((n, c) => n + grades.filter((g) => {
    const cell = gridCell(c, g, sections)
    return cell.kind === 'vacant' || (cell.kind === 'split' && cell.lines.some((l) => !l.teacher))
  }).length, 0)
}
