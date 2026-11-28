import { useTenant } from '@/lib/shell-context'

export type KnownArchetype = 'PABSON' | 'GENERIC'

/**
 * Settings branch on the tenant's archetype, never on its country (DR-002).
 * null when it can't be read: GET /tenants/:id refuses everyone but
 * organization admins, so a principal or teacher has no archetype on the client.
 */
export function useArchetype(): KnownArchetype | null {
  const archetype = useTenant().archetype
  return archetype === 'PABSON' || archetype === 'GENERIC' ? archetype : null
}

/** For admin pages, where the archetype is read; unknown reads as GENERIC, whose labels are true for every tenant. */
export function useIsPabson(): boolean {
  return useArchetype() === 'PABSON'
}
