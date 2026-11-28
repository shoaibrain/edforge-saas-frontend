import { useContext } from 'react'
import { isAcadFlagOn, internalTenantIds, withFlagOverrides, type AcadFlag } from '@edforge/config/acad-flags'
import { ABACContext } from './hooks'

const ENV = (import.meta as { env?: Record<string, string | boolean | undefined> }).env
const INTERNAL_TENANT_IDS = internalTenantIds(ENV?.VITE_INTERNAL_TENANT_IDS as string | undefined)
const FLAGS = withFlagOverrides(ENV?.VITE_ACAD_UI_FLAG_OVERRIDES as string | undefined, ENV?.PROD === true)

/** Whether an Academics Wave 1 flag is on for the signed-in tenant, per the frontend allowlist. */
export function useAcadFlag(flag: AcadFlag): boolean {
  const tenantId = useContext(ABACContext)?.user?.tenantId
  return isAcadFlagOn(flag, tenantId, INTERNAL_TENANT_IDS, FLAGS)
}
