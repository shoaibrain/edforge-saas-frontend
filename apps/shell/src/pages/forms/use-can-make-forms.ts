import { useContext } from 'react'
import { ABACContext } from '@edforge/abac'

/**
 * The server lets leaders and office staff write forms (FORM_MANAGERS_ONLY for
 * anyone else), so the screen asks the signed-in roles first and never offers a
 * button that ends in a refusal.
 */
export function useCanMakeForms(schoolId: string): boolean {
  const user = useContext(ABACContext)?.user
  if (!user) return false
  if (user.globalRole === 'TenantAdmin') return true
  const roles = [...(user.schoolRoles?.[schoolId] ?? []), user.assignments?.[schoolId]]
  return roles.some((r) => r === 'Principal' || r === 'VicePrincipal' || r === 'Staff')
}
