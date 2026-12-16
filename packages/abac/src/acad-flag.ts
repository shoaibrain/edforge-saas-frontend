import { useContext } from 'react'
import { isAcadFlagOn, withFlagOverrides, type AcadFlag } from '@edforge/config/acad-flags'
import { ABACContext } from './hooks'

const ENV = (import.meta as { env?: Record<string, string | boolean | undefined> }).env
const FLAGS = withFlagOverrides(ENV?.VITE_ACAD_UI_FLAG_OVERRIDES as string | undefined, ENV?.PROD === true)

/** Whether an Academics Wave 1 flag is on for the signed-in tenant, per the frontend allowlist. */
export function useAcadFlag(flag: AcadFlag): boolean {
  const isInternalTenant = useContext(ABACContext)?.isInternalTenant
  return isAcadFlagOn(flag, isInternalTenant, FLAGS)
}
