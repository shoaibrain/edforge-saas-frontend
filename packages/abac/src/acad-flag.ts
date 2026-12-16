import { useContext } from 'react'
import { isAcadFlagOn, internalTenantIds, withFlagOverrides, type AcadFlag } from '@edforge/config/acad-flags'
import { ABACContext } from './hooks'

// Each read spells import.meta.env.<KEY> in full: the build substitutes only those exact expressions, and an
// alias of import.meta.env holds MODE/DEV/PROD alone, so every VITE_ value read through it was undefined (FE#1213).
type Meta = { env: Record<string, string | boolean | undefined> }
const INTERNAL_TENANT_IDS = internalTenantIds((import.meta as unknown as Meta).env.VITE_INTERNAL_TENANT_IDS as string | undefined)
const FLAGS = withFlagOverrides((import.meta as unknown as Meta).env.VITE_ACAD_UI_FLAG_OVERRIDES as string | undefined, (import.meta as unknown as Meta).env.PROD === true)

/** Whether an Academics Wave 1 flag is on for the signed-in tenant, per the frontend allowlist. */
export function useAcadFlag(flag: AcadFlag): boolean {
  const tenantId = useContext(ABACContext)?.user?.tenantId
  return isAcadFlagOn(flag, tenantId, INTERNAL_TENANT_IDS, FLAGS)
}
