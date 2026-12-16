import { useContext } from 'react'
import { isFinanceFlagOn, withFinanceFlagOverrides, type FinanceFlag } from '@edforge/config/finance-flags'
import { internalTenantIds } from '@edforge/config/acad-flags'
import { ABACContext } from './hooks'

// Each read spells import.meta.env.<KEY> in full: the build substitutes only those exact expressions, and an
// alias of import.meta.env holds MODE/DEV/PROD alone, so every VITE_ value read through it was undefined (FE#1213).
type Meta = { env: Record<string, string | boolean | undefined> }
const INTERNAL_TENANT_IDS = internalTenantIds((import.meta as unknown as Meta).env.VITE_INTERNAL_TENANT_IDS as string | undefined)
const FLAGS = withFinanceFlagOverrides((import.meta as unknown as Meta).env.VITE_FINANCE_UI_FLAG_OVERRIDES as string | undefined, (import.meta as unknown as Meta).env.PROD === true)

/** Whether a finance flag for a not-yet-deployed backend contract is on for the signed-in tenant. */
export function useFinanceFlag(flag: FinanceFlag): boolean {
  const tenantId = useContext(ABACContext)?.user?.tenantId
  return isFinanceFlagOn(flag, tenantId, INTERNAL_TENANT_IDS, FLAGS)
}
