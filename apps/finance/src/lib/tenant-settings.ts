/**
 * The finance module's one reader of `GET /tenants/my/settings` (any tenant
 * user): the layout's regional fallback and the refund approval setting
 * (FIN-7.3) both come from it.
 */

import { useQuery } from '@tanstack/react-query'
import { apiGet } from '@edforge/api-client'
import type { RefundApprovalPolicy } from '@edforge/types'

export type RegionalSettings = {
  defaultCurrency?: string
  defaultTimezone?: string
  defaultDateFormat?: string
  defaultTimeFormat?: '12h' | '24h'
  defaultCalendarSystem?: 'gregorian' | 'bikram_sambat'
  enableDualDateDisplay?: boolean
  defaultNumberFormat?: 'south_asian' | 'international'
  defaultLocale?: string
  defaultWeekStartsOn?: 'sunday' | 'monday'
}

export interface MyTenantSettings {
  regional?: RegionalSettings
  policies?: { refundApprovalEnabled?: unknown; refundApprovalThreshold?: unknown }
}

export function fetchMyTenantSettings(): Promise<MyTenantSettings> {
  return apiGet<MyTenantSettings>('/tenants/my/settings')
}

/** Absent or malformed means off; a missing threshold is 0 (as the server reads it). */
export function refundApprovalPolicyOf(settings: MyTenantSettings | null | undefined): RefundApprovalPolicy {
  const p = settings?.policies
  const threshold = p?.refundApprovalThreshold
  return {
    enabled: p?.refundApprovalEnabled === true,
    threshold: typeof threshold === 'number' && Number.isFinite(threshold) && threshold >= 0 ? threshold : 0,
  }
}

/** Above the threshold needs a request; equal passes. Compared in paisa, as the server compares money. */
export function refundNeedsApproval(policy: RefundApprovalPolicy | null | undefined, amount: number): boolean {
  if (!policy?.enabled) return false
  return Math.round(amount * 100) > Math.round(policy.threshold * 100)
}

export const tenantSettingsKeys = {
  mine: ['finance', 'tenant-my-settings'] as const,
}

/**
 * The tenant's refund approval setting; `null` while loading or when it
 * could not be read (the server's 403 REFUND_APPROVAL_REQUIRED still
 * applies, and the refund dialog handles it).
 */
export function useRefundApprovalPolicy(): RefundApprovalPolicy | null {
  const query = useQuery({
    queryKey: tenantSettingsKeys.mine,
    queryFn: fetchMyTenantSettings,
    staleTime: 5 * 60_000,
    retry: 1,
  })
  return query.data ? refundApprovalPolicyOf(query.data) : null
}
