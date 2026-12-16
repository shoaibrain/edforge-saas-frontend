import { useContext } from 'react'
import { isFinanceFlagOn, withFinanceFlagOverrides, type FinanceFlag } from '@edforge/config/finance-flags'
import { ABACContext } from './hooks'

const ENV = (import.meta as { env?: Record<string, string | boolean | undefined> }).env
const FLAGS = withFinanceFlagOverrides(ENV?.VITE_FINANCE_UI_FLAG_OVERRIDES as string | undefined, ENV?.PROD === true)

/** Whether a finance flag for a not-yet-deployed backend contract is on for the signed-in tenant. */
export function useFinanceFlag(flag: FinanceFlag): boolean {
  const isInternalTenant = useContext(ABACContext)?.isInternalTenant
  return isFinanceFlagOn(flag, isInternalTenant, FLAGS)
}
