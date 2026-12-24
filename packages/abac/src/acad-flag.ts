import { useContext } from 'react'
import { isAcadFlagOn, internalTenantIds, withFlagOverrides, type AcadFlag } from '@edforge/config/acad-flags'
import { ABACContext } from './hooks'
import { SAMPLE_BUILD } from './sample-build'

// Rsbuild replaces only a literal `import.meta.env.NAME`: reading the env object and then a property leaves every flag at its default.
const INTERNAL_TENANT_IDS = internalTenantIds(import.meta.env.VITE_INTERNAL_TENANT_IDS)
const FLAGS = withFlagOverrides(import.meta.env.VITE_ACAD_UI_FLAG_OVERRIDES, import.meta.env.PROD === true)

/** Whether an Academics Wave 1 flag is on for the signed-in tenant, per the frontend allowlist. */
export function useAcadFlag(flag: AcadFlag): boolean {
  const tenantId = useContext(ABACContext)?.user?.tenantId
  return isAcadFlagOn(flag, tenantId, INTERNAL_TENANT_IDS, FLAGS, SAMPLE_BUILD)
}
