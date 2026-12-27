import type { GradeRow } from './grades'

export interface DrawnGradeLine {
  key: string
  /** The grades the line stands for, in school order. */
  grades: GradeRow[]
  /** Null when the year's classes could not be read. */
  classes: string[] | null
  students: number | null
  teacher: string | null
  missingTeacher: boolean
}

/**
 * The drawn class list: a grade with one class or none has its own line;
 * neighbouring grades with the same two or more classes share one.
 */
export function drawnGradeLines(rows: readonly GradeRow[]): DrawnGradeLine[] {
  const lines: DrawnGradeLine[] = []
  for (const row of rows) {
    const groups = row.groups
    const classes = groups ? groups.map((g) => g.short) : null
    const missingTeacher = !!groups?.some((g) => !g.hasTeacher)
    const last = lines[lines.length - 1]
    if (last && classes && classes.length > 1 && last.classes?.join() === classes.join()) {
      last.grades.push(row)
      last.students = (last.students ?? 0) + (row.students ?? 0)
      last.missingTeacher ||= missingTeacher
      continue
    }
    const teacher = groups?.length === 1 ? (row.classrooms?.find((c) => c.teacherName)?.teacherName ?? null) : null
    lines.push({ key: row.code, grades: [row], classes, students: row.students, teacher, missingTeacher })
  }
  return lines
}
