import type { StudentLeave } from '@edforge/api-client/school-life'

/** Waiting asks first, oldest day first; decided ones after, newest first. */
export function splitQueue(items: readonly StudentLeave[]): { waiting: StudentLeave[]; decided: StudentLeave[] } {
  const waiting = items.filter((l) => l.status === 'pending').sort((a, b) => a.fromDate.localeCompare(b.fromDate) || a.leaveId.localeCompare(b.leaveId))
  const decided = items.filter((l) => l.status === 'approved' || l.status === 'rejected').sort((a, b) => b.fromDate.localeCompare(a.fromDate))
  return { waiting, decided }
}

/**
 * The server sends a leave's reason only to the family and to the people who
 * may decide it (principal, vice principal, tenant admin, the class teacher).
 * A queue row without a reason is one this person may read but not decide.
 */
export function mayDecide(leave: Pick<StudentLeave, 'reason' | 'status'>): boolean {
  return leave.status === 'pending' && typeof leave.reason === 'string'
}
