/**
 * A classroom's teachers, subject by subject, with the periods each has in a
 * week. The class's subject classrooms are the ones Classes groups with it: the
 * same grade and section.
 */

export interface TaughtRow {
  id: string
  subject: string
  teacher: string
  teacherId: string
  meetings?: readonly unknown[]
}

export interface ClassTeacherLine {
  key: string
  subject: string
  teacher: string
  homeroom: boolean
  periods: number
}

export function classTeachers(rows: readonly TaughtRow[], classroomIds: readonly string[], homeroomTeacherId: string | undefined): ClassTeacherLine[] {
  const lines = new Map<string, ClassTeacherLine>()
  for (const row of rows) {
    if (!classroomIds.includes(row.id) || !row.subject || !row.teacher) continue
    const key = `${row.subject}|${row.teacherId}`
    const line = lines.get(key) ?? { key, subject: row.subject, teacher: row.teacher, homeroom: !!homeroomTeacherId && row.teacherId === homeroomTeacherId, periods: 0 }
    line.periods += row.meetings?.length ?? 0
    lines.set(key, line)
  }
  return [...lines.values()].sort((a, b) => b.periods - a.periods || a.subject.localeCompare(b.subject))
}
