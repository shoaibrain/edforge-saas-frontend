/**
 * Duplicate records and their merge: the pairs to review (from the server's
 * candidate groups), which record to keep by default, and what a merge moves,
 * in the words a school uses rather than table names. Pure, so the review,
 * the preview and tests share one implementation.
 */
import type { DuplicateCandidateGroup, DuplicateCandidateStudent, StudentMatchReason } from '../../types/wave1'
import { statusGroup } from './students'

export interface DuplicatePair {
  key: string
  confidence: 'high' | 'medium'
  reasons: StudentMatchReason[]
  students: [DuplicateCandidateStudent, DuplicateCandidateStudent]
}

/** Every matching pair of every group, strongest first, in the order the server sent them. */
export function duplicatePairs(groups: readonly DuplicateCandidateGroup[]): DuplicatePair[] {
  const out: DuplicatePair[] = []
  for (const group of groups) {
    const byId = new Map(group.students.map((s) => [s.studentId, s]))
    for (const pair of group.pairs) {
      const a = byId.get(pair.studentIds[0])
      const b = byId.get(pair.studentIds[1])
      if (!a || !b) continue
      out.push({ key: pair.studentIds.join('|'), confidence: pair.confidence, reasons: pair.reasonCodes, students: [a, b] })
    }
  }
  return out.sort((x, y) => (x.confidence === y.confidence ? 0 : x.confidence === 'high' ? -1 : 1))
}

type Keepable = Pick<DuplicateCandidateStudent, 'studentId' | 'status'>

/** The record to keep unless the person picks the other: the one still at school, else the first. */
export function defaultKeep([a, b]: readonly [Keepable, Keepable]): string {
  return statusGroup(a.status) === 'left' && statusGroup(b.status) !== 'left' ? b.studentId : a.studentId
}

export type MergeKind = 'enrollments' | 'classrooms' | 'marks' | 'attendance' | 'exams' | 'resultCards' | 'family' | 'documents' | 'certificates' | 'other'

const KIND_OF: Record<string, MergeKind> = {
  ENROLLMENT: 'enrollments',
  SEC_ENROLL: 'classrooms',
  GRADE: 'marks',
  ATTENDANCE: 'attendance',
  SCHOOL_ATTENDANCE: 'attendance',
  SECTION_ATTENDANCE: 'attendance',
  STUDENT_MONTHLY_ATTENDANCE: 'attendance',
  EXAM_SCORE: 'exams',
  RESULT_CARD: 'resultCards',
  FAMILY_MEMBER: 'family',
  STUDENT_DOCUMENT: 'documents',
  TRANSFER_CERTIFICATE_NUMBER: 'certificates',
}

const ORDER: readonly MergeKind[] = ['enrollments', 'classrooms', 'marks', 'attendance', 'exams', 'resultCards', 'family', 'documents', 'certificates', 'other']

/** Rows by entity type, as the server counts them, summed into what a school calls them, in a fixed order. */
export function mergeKinds(rows: Readonly<Record<string, number>>): Array<{ kind: MergeKind; count: number }> {
  const sums = new Map<MergeKind, number>()
  for (const [type, count] of Object.entries(rows)) {
    if (!count) continue
    const kind = KIND_OF[type] ?? 'other'
    sums.set(kind, (sums.get(kind) ?? 0) + count)
  }
  return ORDER.filter((k) => sums.has(k)).map((kind) => ({ kind, count: sums.get(kind) ?? 0 }))
}
