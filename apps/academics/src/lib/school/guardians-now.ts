import { getStudent } from '../../services/academics.service'

/**
 * The guardians as they are now. A save sends the whole list, so it is built on
 * this and not on the list the page opened with, which someone else may have
 * changed since.
 */
export async function guardiansNow(studentId: string, schoolId: string | null | undefined) {
  const student = await getStudent(studentId, schoolId ?? undefined)
  const { withheldFields } = student as { withheldFields?: string[] }
  if (withheldFields?.includes('guardians')) throw new Error('guardians-not-read')
  return { guardians: student.guardians ?? [], version: (student as { version?: number }).version, updatedAt: student.updatedAt }
}
