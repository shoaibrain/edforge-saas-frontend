import { useContext } from 'react'
import { isAcadFlagOn, withFlagOverrides, type AcadFlag } from '@edforge/config/acad-flags'
import { internalTenantHashes } from '@edforge/config/tenant-hash'
import { ABACContext } from './hooks'
import { SAMPLE_BUILD } from './sample-build'

// Rsbuild replaces only a literal `import.meta.env.NAME`: reading the env object and then a property leaves every flag at its default.
// The build hashes the tenant list (apps/shell/rsbuild.config.ts): no tenant id ships in the app.
const INTERNAL_TENANT_HASHES = internalTenantHashes(import.meta.env.PUBLIC_INTERNAL_TENANT_HASHES)
// The mocked full suite runs a production build. Its placeholder user pool can sign nobody in, so
// only that build may switch on the bus pages its specs cover.
const MOCKED_BUILD = import.meta.env.VITE_COGNITO_USER_POOL_ID === 'us-west-2_e2e000'
const RELEASED = import.meta.env.PROD === true && !MOCKED_BUILD
// Outside a released build one browser spec can switch a page off for itself, so the way back stays tested.
const OWN_OVERRIDES = RELEASED ? undefined : (globalThis.localStorage?.getItem('edforge-flag-overrides') ?? undefined)
const FLAGS = withFlagOverrides(
  OWN_OVERRIDES,
  RELEASED,
  withFlagOverrides(import.meta.env.VITE_ACAD_UI_FLAG_OVERRIDES ?? (MOCKED_BUILD ? '{"acadBusPages":"all"}' : undefined), RELEASED),
)

/** Whether an Academics Wave 1 flag is on for the signed-in tenant, per the frontend allowlist. */
export function useAcadFlag(flag: AcadFlag): boolean {
  const context = useContext(ABACContext)
  const tenantId = context?.user?.tenantId
  const switches = context?.serverSwitches
  return isAcadFlagOn(flag, tenantId, INTERNAL_TENANT_HASHES, FLAGS, SAMPLE_BUILD, switches)
}
