import { useContext } from 'react'
import { isFinanceFlagOn, withFinanceFlagOverrides, type FinanceFlag } from '@edforge/config/finance-flags'
import { internalTenantIds } from '@edforge/config/acad-flags'
import { ABACContext } from './hooks'
import { SAMPLE_BUILD } from './sample-build'

// Rsbuild replaces only a literal `import.meta.env.NAME`: reading the env object and then a property leaves every flag at its default.
const INTERNAL_TENANT_IDS = internalTenantIds(import.meta.env.VITE_INTERNAL_TENANT_IDS)
const FLAGS = withFinanceFlagOverrides(import.meta.env.VITE_FINANCE_UI_FLAG_OVERRIDES, import.meta.env.PROD === true)

/** Whether a finance flag for a not-yet-deployed backend contract is on for the signed-in tenant. */
export function useFinanceFlag(flag: FinanceFlag): boolean {
  const tenantId = useContext(ABACContext)?.user?.tenantId
  return isFinanceFlagOn(flag, tenantId, INTERNAL_TENANT_IDS, FLAGS, SAMPLE_BUILD)
}
