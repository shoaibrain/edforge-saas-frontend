import { useContext } from 'react'
import { isFinanceFlagOn, withFinanceFlagOverrides, type FinanceFlag } from '@edforge/config/finance-flags'
import { internalTenantHashes } from '@edforge/config/tenant-hash'
import { ABACContext } from './hooks'
import { SAMPLE_BUILD } from './sample-build'

// Rsbuild replaces only a literal `import.meta.env.NAME`: reading the env object and then a property leaves every flag at its default.
// The build hashes the tenant list (apps/shell/rsbuild.config.ts): no tenant id ships in the app.
const INTERNAL_TENANT_HASHES = internalTenantHashes(import.meta.env.PUBLIC_INTERNAL_TENANT_HASHES)
const FLAGS = withFinanceFlagOverrides(import.meta.env.VITE_FINANCE_UI_FLAG_OVERRIDES, import.meta.env.PROD === true)

/** Whether a finance flag for a not-yet-deployed backend contract is on for the signed-in tenant. */
export function useFinanceFlag(flag: FinanceFlag): boolean {
  const context = useContext(ABACContext)
  const tenantId = context?.user?.tenantId
  const switches = context?.serverSwitches
  return isFinanceFlagOn(flag, tenantId, INTERNAL_TENANT_HASHES, FLAGS, SAMPLE_BUILD, switches)
}
