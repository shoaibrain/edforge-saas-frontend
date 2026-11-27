import { useTenant } from '@/lib/shell-context'

/**
 * Settings branch on the tenant's archetype, never on its country (DR-002).
 * Unknown (still loading) reads as GENERIC: the generic labels are true for
 * every tenant, the PABSON ones are not.
 */
export function useIsPabson(): boolean {
  return useTenant().archetype === 'PABSON'
}
