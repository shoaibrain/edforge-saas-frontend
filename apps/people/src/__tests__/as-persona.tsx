/**
 * A signed-in persona for a test, through the real ABAC context: the matrix
 * in packages/abac decides, as in the app. `asPersona('Principal')` holds the
 * Principal role at the school; 'TenantAdmin' is the organization admin.
 */
import type { ReactNode } from 'react'
import { ABACContext, type ABACContextValue } from '@edforge/abac'
import type { SchoolRole } from '@edforge/types'

export type Persona = 'TenantAdmin' | SchoolRole

function personaContext(persona: Persona, opts: { schoolId?: string; userId?: string } = {}): ABACContextValue {
  const schoolId = opts.schoolId ?? 'school-hill'
  const admin = persona === 'TenantAdmin'
  return {
    user: {
      id: opts.userId ?? `user-${persona.toLowerCase()}`,
      email: `${persona.toLowerCase()}@school.example`,
      name: persona,
      globalRole: admin ? 'TenantAdmin' : 'StandardUser',
      tenantId: 'tenant-1',
      assignments: admin ? {} : { [schoolId]: persona },
    },
    activeSchoolId: schoolId,
    permissionsBySchool: null,
  }
}

export function AsPersona({ persona, schoolId, userId, children }: { persona: Persona; schoolId?: string; userId?: string; children: ReactNode }) {
  return <ABACContext.Provider value={personaContext(persona, { schoolId, userId })}>{children}</ABACContext.Provider>
}
