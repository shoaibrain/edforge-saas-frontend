/**
 * The people and records an audit entry is about, read from the entry
 * itself: the subject's staff or student id on the people audit, and the
 * student, classroom or course keyed in an academic target's id. Neither
 * trail stores names, so the page looks each one up once by id.
 */

import type { PeopleAuditEventDto } from '@aibrains/shared-types'
import type { AcademicAuditEventDto } from '@/types/wave1'

export type RecordKind = 'staff' | 'student' | 'course' | 'section'

export interface RecordRef {
  kind: RecordKind
  id: string
  /** The school the record belongs to; academics records are read through it. */
  schoolId?: string
}

export interface AcademicSubject {
  studentId?: string
  sectionId?: string
  courseId?: string
}

const some = (value: string | undefined) => value || undefined

/**
 * The student, classroom and course in an academic target. Targets are keyed
 * by the stored entity key (`ENROLLMENT#school#year#student`,
 * `SEC_ENROLL#school#section#student`, `GRADE#student#course#term`, …) or by
 * the bare id for a course, classroom or student.
 */
export function academicSubjectOf(target: AcademicAuditEventDto['target']): AcademicSubject {
  const parts = target.id.split('#')
  const [prefix] = parts
  switch (prefix) {
    case 'ENROLLMENT':
      return { studentId: some(parts[3]) }
    case 'SEC_ENROLL':
      return { sectionId: some(parts[2]), studentId: some(parts[3]) }
    case 'SECTION':
      return { sectionId: some(parts[2]) }
    case 'COURSE':
      return { courseId: some(parts[2]) }
    case 'GRADE':
      return { studentId: some(parts[1]), courseId: some(parts[2]) }
    case 'SCH_ATTEND':
      return { studentId: some(parts[2]) }
    case 'SEC_ATTEND':
      return { sectionId: some(parts[2]), studentId: some(parts[3]) }
  }
  if (target.type === 'MessageConsent') return { studentId: some(prefix) }
  if (parts.length > 1) return {}
  if (target.type === 'COURSE' || target.type === 'Course') return { courseId: some(target.id) }
  if (target.type === 'Section') return { sectionId: some(target.id) }
  if (target.type === 'Student') return { studentId: some(target.id) }
  return {}
}

export function academicRecordRefs(events: readonly AcademicAuditEventDto[]): RecordRef[] {
  return events.flatMap((event): RecordRef[] => {
    const { studentId, sectionId, courseId } = academicSubjectOf(event.target)
    const schoolId = event.schoolId
    return [
      ...(studentId ? [{ kind: 'student' as const, id: studentId, schoolId }] : []),
      ...(sectionId ? [{ kind: 'section' as const, id: sectionId, schoolId }] : []),
      ...(courseId ? [{ kind: 'course' as const, id: courseId, schoolId }] : []),
    ]
  })
}

/** Staff and students the people audit is about who have no user account to name them by. */
export function peopleRecordRefs(events: readonly PeopleAuditEventDto[]): RecordRef[] {
  return events.flatMap(({ subject }): RecordRef[] => {
    if (subject.userId) return []
    if (subject.staffId) return [{ kind: 'staff', id: subject.staffId }]
    if (subject.studentId) return [{ kind: 'student', id: subject.studentId, schoolId: subject.schoolId }]
    return []
  })
}

export function recordRefKey(ref: RecordRef): string {
  return `${ref.kind}:${ref.schoolId ?? ''}:${ref.id}`
}
