import { useContactReach } from './useContactReach'
import { useStudentFamily } from './useFamily'

export type GuardianReach = 'allowed' | 'restricted' | 'unknown'

export interface ReachPerson {
  firstName?: string | null
  lastName?: string | null
  name?: string | null
  phone?: string | null
  email?: string | null
  contactId?: string | null
  contactRestricted?: boolean
}

/**
 * The one answer to "may this guardian be shown a number for, or offered a
 * call?". A "no contact" mark on any brother's or sister's record counts.
 * `unknown` until every record is in, and nothing is offered then.
 * `enabled: false` is for the family's own view, which reads only this record.
 */
export function useGuardianReach(student: { studentId: string; schoolId?: string }, { enabled = true }: { enabled?: boolean } = {}) {
  const family = useStudentFamily(student.studentId, student.schoolId ?? '', { enabled: enabled && !!student.schoolId })
  const siblings = family.data?.siblings ?? []
  const { known, mayReach } = useContactReach(enabled && family.data ? [student.studentId, ...siblings.map((s) => s.studentId)] : [])
  return (person: ReachPerson): GuardianReach => {
    if (person.contactRestricted) return 'restricted'
    if (!enabled) return 'allowed'
    if (!known) return 'unknown'
    const name = person.name ?? `${person.firstName ?? ''} ${person.lastName ?? ''}`
    return mayReach({ name, phone: person.phone, email: person.email, contactId: person.contactId }) ? 'allowed' : 'restricted'
  }
}
