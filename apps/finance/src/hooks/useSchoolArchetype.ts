/**
 * The tenant's archetype (PABSON | GENERIC | …) as the shell broadcasts it,
 * or null when it is not known (the shell reads it only where the tenant
 * record is readable). Branch on the archetype, never on the country.
 */
import { useEffect, useState } from 'react'
import { getSchoolContext, onSchoolChange } from '@edforge/config/school-context-channel'

export function useSchoolArchetype(): string | null {
  const [archetype, setArchetype] = useState<string | null>(() => getSchoolContext().archetype ?? null)
  useEffect(
    () =>
      onSchoolChange((payload) => {
        // The channel keeps the last archetype when a broadcast omits it.
        setArchetype(payload.archetype ?? getSchoolContext().archetype ?? null)
      }),
    [],
  )
  return archetype
}
