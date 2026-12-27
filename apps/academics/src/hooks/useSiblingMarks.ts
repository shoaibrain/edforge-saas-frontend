import type { ContactSnapshot, GuardianReach } from '@edforge/types'
import { isRestrictedContact } from '@edforge/types'
import { useContactReach } from './useContactReach'
import { useStudentFamily } from './useFamily'

export type SiblingMark = 'clear' | 'marked' | 'reading'

/**
 * Whether a "no contact" mark covers this person on this child's record or on
 * a brother's or sister's. A record that can't be read adds nothing, so those
 * numbers stay as this child's own record has them. A partial step: one answer
 * from the server is to replace it.
 */
export function useSiblingMarks(
  student: { studentId: string; schoolId?: string; guardians?: readonly GuardianReach[] },
  { enabled = true }: { enabled?: boolean } = {},
) {
  const on = enabled && !!student.schoolId
  const family = useStudentFamily(student.studentId, student.schoolId ?? '', { enabled: on })
  const siblings = (family.data?.siblings ?? []).map((s) => s.studentId).filter((id) => id !== student.studentId)
  const reads = useContactReach(on ? siblings : [], student.schoolId)
  const reading = on && ((!family.data && !family.isError && !family.failureCount) || reads.reading)
  return (contact: ContactSnapshot): SiblingMark => {
    if (!on) return 'clear'
    if (isRestrictedContact(contact, student.guardians ?? []) || reads.isRestricted(contact)) return 'marked'
    return reading ? 'reading' : 'clear'
  }
}
