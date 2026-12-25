import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { useContactReach } from '../../../hooks/useContactReach'
import { useStudentFamily } from '../../../hooks/useFamily'

type Guardian = NonNullable<StudentProfileResponseDto['guardians']>[number]

/**
 * Whether staff may see a guardian's number. "No contact" on any brother's or
 * sister's record holds here too: `unknown` until the family and every record
 * are read. A family reader sees their own record's marks only.
 */
export function useGuardianReach(student: StudentProfileResponseDto, readerIsFamily: boolean) {
  const family = useStudentFamily(student.studentId, student.schoolId, { enabled: !readerIsFamily })
  const reach = useContactReach(
    !readerIsFamily && family.data ? [student.studentId, ...family.data.siblings.map((s) => s.studentId)] : [],
  )

  return (g: Guardian): 'open' | 'restricted' | 'unknown' => {
    if (g.contactRestricted) return 'restricted'
    if (readerIsFamily) return 'open'
    if (!reach.known) return 'unknown'
    const contact = { contactId: g.guardianId, name: `${g.firstName} ${g.lastName}`, phone: g.phone, email: g.email }
    return reach.mayReach(contact) ? 'open' : 'restricted'
  }
}
