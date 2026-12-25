/** The two answers to a grade mismatch (Classes, To fix). Each is one server write. */
import { apiPost } from '../lib/api'

/** Ends the student's memberships in one class and joins every classroom of another, or changes nothing. */
export interface ClassMoveBody {
  academicYearId: string
  fromSectionId: string
  toSectionId: string
  /** The same id again changes nothing. */
  requestId: string
}

/** `effectiveDate` is the first day in the new class: the next school day unless one is sent. */
export async function moveStudentToClass(schoolId: string, studentId: string, body: ClassMoveBody): Promise<{ effectiveDate: string }> {
  return apiPost<{ effectiveDate: string }>(`/academics/schools/${schoolId}/students/${studentId}/class-move`, body)
}

/** Changes the student record's grade and the year's enrollment grade together. */
export interface GradeCorrectionBody {
  academicYearId: string
  gradeLevel: string
  expectedGradeLevel: string
  requestId: string
}

export async function correctStudentGrade(schoolId: string, studentId: string, body: GradeCorrectionBody): Promise<void> {
  await apiPost(`/academics/schools/${schoolId}/students/${studentId}/grade-correction`, body)
}
