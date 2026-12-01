import { useContext } from 'react'
import { internalTenantIds } from '@edforge/config/acad-flags'
import { isCalendarFlagOn, withCalendarFlagOverrides, type CalendarFlag } from '@edforge/config/calendar-flags'
import { ABACContext } from './hooks'

const ENV = (import.meta as { env?: Record<string, string | boolean | undefined> }).env
const INTERNAL_TENANT_IDS = internalTenantIds(ENV?.VITE_INTERNAL_TENANT_IDS as string | undefined)
const FLAGS = withCalendarFlagOverrides(ENV?.VITE_CALENDAR_UI_FLAG_OVERRIDES as string | undefined, ENV?.PROD === true)

/** Whether a calendar rollout flag (FL-01) is on for the signed-in tenant. */
export function useCalendarFlag(flag: CalendarFlag): boolean {
  const tenantId = useContext(ABACContext)?.user?.tenantId
  return isCalendarFlagOn(flag, tenantId, INTERNAL_TENANT_IDS, FLAGS)
}
