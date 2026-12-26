/**
 * The signed-in person as a conversation party. A staff member is their staff
 * record, a parent their own account, a student their student record. Empty
 * until it is read, so no message is wrongly marked "You".
 */
import { useCurrentUserProfile } from '../../../hooks/useCurrentUserAvatar'
import { useStudentIdentity } from '../../../hooks/useStudentIdentity'
import { useAuthStore } from '../../../stores/auth.store'
import { partyKey } from './conversation-model'
import type { MessagesPersona } from './segments'

export function useMyParty(persona: MessagesPersona): string {
  const userId = useAuthStore((s) => s.user?.id)
  const profile = useCurrentUserProfile()
  const { studentId } = useStudentIdentity()
  if (persona === 'parent') return userId ? partyKey({ kind: 'guardian', id: userId }) : ''
  if (persona === 'student') return studentId ? partyKey({ kind: 'student', id: studentId }) : ''
  return profile.data?.staffId ? partyKey({ kind: 'staff', id: profile.data.staffId }) : ''
}
