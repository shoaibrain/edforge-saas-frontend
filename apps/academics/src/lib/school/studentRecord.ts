/** Small pure helpers of a student's record. */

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
