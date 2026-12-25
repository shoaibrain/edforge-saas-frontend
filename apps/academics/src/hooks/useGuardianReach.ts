import { useContactReach } from './useContactReach'
import { useStudentFamily } from './useFamily'

export type GuardianReach = 'allowed' | 'restricted' | 'unchecked' | 'unknown'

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
 * `unknown` while the records are being read, `unchecked` when one of them
 * can't be read (this reader may not open a sibling's record). Nothing is
 * offered in either case, and `unchecked` says to ask the office, which tells
 * nothing about whether a mark exists.
 * `enabled: false` is for the family's own view, which reads only this record.
 */
export function useGuardianReach(student: { studentId: string; schoolId?: string }, { enabled = true }: { enabled?: boolean } = {}) {
  const family = useStudentFamily(student.studentId, student.schoolId ?? '', { enabled: enabled && !!student.schoolId })
  const siblings = family.data?.siblings ?? []
  const { known, failed, mayReach, isRestricted } = useContactReach(
    enabled && family.data ? [student.studentId, ...siblings.map((s) => s.studentId)] : [],
    student.schoolId,
  )
  // `anyone`: an emergency contact need not be a guardian, so only a match with a marked one holds them back.
  return (person: ReachPerson, { anyone = false }: { anyone?: boolean } = {}): GuardianReach => {
    if (person.contactRestricted) return 'restricted'
    if (!enabled) return 'allowed'
    if (!known) return failed || family.isError ? 'unchecked' : 'unknown'
    const name = person.name ?? `${person.firstName ?? ''} ${person.lastName ?? ''}`
    const contact = { name, phone: person.phone, email: person.email, contactId: person.contactId }
    return (anyone ? !isRestricted(contact) : mayReach(contact)) ? 'allowed' : 'restricted'
  }
}
