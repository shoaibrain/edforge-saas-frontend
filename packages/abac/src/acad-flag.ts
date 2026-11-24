import { useContext } from 'react'
import { isAcadFlagOn, internalTenantIds, type AcadFlag } from '@edforge/config/acad-flags'
import { ABACContext } from './hooks'

const INTERNAL_TENANT_IDS = internalTenantIds((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_INTERNAL_TENANT_IDS)

/** Whether an Academics Wave 1 flag is on for the signed-in tenant, per the frontend allowlist. */
export function useAcadFlag(flag: AcadFlag): boolean {
  const tenantId = useContext(ABACContext)?.user?.tenantId
  return isAcadFlagOn(flag, tenantId, INTERNAL_TENANT_IDS)
}
