import { useContext } from 'react'
import { ABACContext, useAcadFlag } from '@edforge/abac'
import { isLeader, studentsPersona } from '../../../lib/school/students-list'

/** The server prints cards for TenantAdmin, Principal and VicePrincipal only, while its switch is on. */
export function useMayPrintIdCards(schoolId: string): { on: boolean; allowed: boolean } {
  const user = useContext(ABACContext)?.user
  const persona = studentsPersona(user, schoolId)
  return { on: useAcadFlag('acadIdCards'), allowed: !!persona && isLeader(persona) }
}
