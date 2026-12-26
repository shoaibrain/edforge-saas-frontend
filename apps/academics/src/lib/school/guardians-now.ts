import { getStudent } from '../../services/academics.service'
import { isOmitted } from './optional-fields'
import { requireSchool } from './require-school'

/**
 * The guardians as they are now. A save sends the whole list, so it is built on
 * this and not on the list the page opened with, which someone else may have
 * changed since.
 */
export async function guardiansNow(studentId: string, schoolId: string | null | undefined) {
  const student = await getStudent(studentId, requireSchool(schoolId))
  if (isOmitted(student, 'guardians')) throw new Error('guardians-not-read')
  return student.guardians ?? []
}
