/**
 * The student record's pure helpers: the reader's persona and what it sees,
 * the profile's own classroom, and a guardian's relationship in words.
 */
import type { SchoolRole, UserIdentity } from '@edforge/types'
import { studentsPersona, type StudentsPersona } from './students-list'

interface RecordClassroom {
  classroomId: string
  name: string
  subject?: string
  teacherName?: string
}

/**
 * The student's own classroom: the one without a subject, or the only one.
 * Subject classes alone name no classroom, so none is guessed.
 */
export function homeClassroom<C extends RecordClassroom>(classrooms: readonly C[] | undefined): C | null {
  const list = classrooms ?? []
  return list.find((c) => !c.subject) ?? (list.length === 1 ? list[0]! : null)
}

/** A guardian's relationship in words, or the stored value when it has none. */
export function relationshipLabel(r: string, t: (k: string) => string): string {
  const label = t(`school.students.relationship.${r}`)
  return label === `school.students.relationship.${r}` ? r : label
}

export type RecordPersona = StudentsPersona | 'parent' | 'student'

/** Who is reading the record: a staff sheet, or the family. Null when the reader has no role here. */
export function recordPersona(user: Pick<UserIdentity, 'globalRole' | 'assignments' | 'schoolRoles'> | null | undefined, schoolId: string | null | undefined): RecordPersona | null {
  const staff = studentsPersona(user, schoolId)
  if (staff) return staff
  if (!user || !schoolId) return null
  const roles = new Set<SchoolRole>([...(user.assignments?.[schoolId] ? [user.assignments[schoolId]] : []), ...(user.schoolRoles?.[schoolId] ?? [])])
  if (roles.has('Parent')) return 'parent'
  if (roles.has('Student')) return 'student'
  return null
}

export interface RecordSees {
  /** Marks, the GPA and the Results tab. */
  marks: boolean
  /** The health detail; the others see only that there is a note. */
  health: boolean
  /** What changed: the school's own history of the record. */
  history: boolean
  /** Staff who call the family. */
  family: boolean
  /** The class teacher's name in the record's line. */
  classTeacher: boolean
}

export function recordSees(p: RecordPersona | null): RecordSees {
  const familyReader = p === 'parent' || p === 'student'
  return {
    marks: p !== 'accountant' && p !== 'librarian',
    health: p === 'nurse' || p === 'principal' || p === 'admin' || familyReader,
    history: !familyReader,
    family: !familyReader,
    classTeacher: !familyReader,
  }
}
