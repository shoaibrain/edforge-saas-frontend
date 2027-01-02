/**
 * The sign-in role the server gives a staff login: each current job maps to a
 * school role and the most senior one leads (identity `role-mapper.ts` and
 * `ROLE_SENIORITY`). A login for someone with no current job gets no role.
 */
export type LoginRole = 'Principal' | 'VicePrincipal' | 'Teacher' | 'Counselor' | 'Nurse' | 'Staff' | 'Librarian' | 'Support' | 'TransportCrew'

const ROLE_OF_JOB: Record<string, LoginRole> = {
  principal: 'Principal',
  vice_principal: 'VicePrincipal',
  teacher: 'Teacher',
  substitute: 'Teacher',
  counselor: 'Counselor',
  nurse: 'Nurse',
  librarian: 'Librarian',
  admin_staff: 'Staff',
  support_staff: 'Support',
  it_staff: 'Support',
  contractor: 'Support',
  transport_crew: 'TransportCrew',
}

const SENIORITY: Record<LoginRole, number> = {
  Principal: 100,
  VicePrincipal: 80,
  Teacher: 60,
  Counselor: 50,
  Nurse: 50,
  Staff: 40,
  Librarian: 7,
  Support: 6,
  TransportCrew: 5,
}

/** `rows` are the assignment records; `embedded` the older list on the staff record, read only for a school without a row. */
export function loginRole(
  rows: readonly { schoolId: string; role: string; assignmentStatus?: string }[],
  embedded: readonly { schoolId: string; role: string; endDate?: string }[] = [],
): LoginRole | undefined {
  const current = rows.filter((a) => a.assignmentStatus === 'active')
  const schools = new Set(current.map((a) => a.schoolId))
  return [...current, ...embedded.filter((a) => !a.endDate && !schools.has(a.schoolId))]
    .map((a) => ROLE_OF_JOB[a.role] ?? 'Support')
    .sort((a, b) => SENIORITY[b] - SENIORITY[a])[0]
}
