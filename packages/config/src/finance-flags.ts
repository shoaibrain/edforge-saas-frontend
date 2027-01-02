/**
 * Frontend allowlist for finance controls that call backend contracts not yet
 * deployed. The frontend cannot read the backend's state, so a control that
 * would be wrong against the live API is gated here, off until the backend is
 * deployed and `@aibrains/shared-types` is published.
 *
 * - `finS5Contracts`: edforge#1766 (payments targetKind filter, payerName on a
 *   manual payment, invoices/totals?by=dueDate, collected by payment date).
 * - `finS6Contracts`: edforge#1768 (accounts filters/families/summary, fee
 *   usage views, forecast and unbilled totals, agreements view/preview/end,
 *   cashier drawer close).
 * - `finCheques`: edforge#1505 (cheque clearance: POST payments/:id/clearance,
 *   `clearance` on a cheque payment, `chequesNotCleared` on the dashboard).
 *   The backend's own finCheques switch answers 404 FEATURE_DISABLED while off.
 * - `finMoneyApprovals`: edforge#2357 (only the principal approves money, and
 *   the office asks). 'sample' until the server enforces it.
 * - `finDeliveryReason`: why a receipt's message failed ("the address bounced
 *   it"). No field on the server's delivery record yet.
 * - `finWalletNames`: which wallet a card payment came by (Apple Pay). The
 *   server records the card gateway only.
 * - `finFamilyPay`: a parent pays from Today (edforge#2366, gateways #1937).
 *   Families pay at the school office until online payment is switched on.
 * - `finOverviewPage`: the new Finance overview. 'sample' until edforge#2676 (dashboard summary
 *   include=overview, finPageReads) is live and on, so /finance stays within its request budget,
 *   and the page passes its design checks. Today's overview stays until then.
 * - `finCounterCard`: a card payment recorded by hand. The server refuses `card` until its own
 *   switch of this name is on.
 *
 * Each flag is 'off', 'internal' (tenants in VITE_INTERNAL_TENANT_IDS, shipped as hashes), 'sample' (mocked capture build
 * only) or 'all'. An 'internal' flag with a server switch also waits for the server to say it is on.
 * Non-production builds may override with VITE_FINANCE_UI_FLAG_OVERRIDES, a JSON map of flag → state.
 */

import type { ServerSwitches } from './acad-flags'
import { isInternalTenant } from './tenant-hash'

export type FinanceFlagState = 'off' | 'internal' | 'sample' | 'all'

export const FINANCE_UI_FLAGS = {
  finS5Contracts: 'internal',
  finS6Contracts: 'internal',
  finCheques: 'internal',
  finCounterCard: 'internal',
  finMoneyApprovals: 'sample',
  finDeliveryReason: 'sample',
  finWalletNames: 'sample',
  finFamilyPay: 'sample',
  finOverviewPage: 'sample',
} as const satisfies Record<string, FinanceFlagState>

export type FinanceFlag = keyof typeof FINANCE_UI_FLAGS

const STATES: readonly FinanceFlagState[] = ['off', 'internal', 'sample', 'all']

export function withFinanceFlagOverrides(
  raw: string | undefined,
  isProduction: boolean,
  flags: Readonly<Record<FinanceFlag, FinanceFlagState>> = FINANCE_UI_FLAGS,
): Readonly<Record<FinanceFlag, FinanceFlagState>> {
  if (isProduction || !raw) return flags
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return flags
  }
  if (!parsed || typeof parsed !== 'object') return flags
  const out: Record<string, FinanceFlagState> = { ...flags }
  for (const [flag, state] of Object.entries(parsed as Record<string, unknown>)) {
    if (flag in flags && STATES.includes(state as FinanceFlagState)) out[flag] = state as FinanceFlagState
  }
  return out as Record<FinanceFlag, FinanceFlagState>
}

/** 'internal' flags the backend has no switch for. Any other waits for a switch of its own name (finCheques: the server answers none yet). */
export const FINANCE_NO_SERVER_SWITCH: readonly FinanceFlag[] = ['finS5Contracts', 'finS6Contracts']

export function isFinanceFlagOn(
  flag: FinanceFlag,
  tenantId: string | undefined,
  internalHashes: readonly string[],
  flags: Readonly<Record<FinanceFlag, FinanceFlagState>> = FINANCE_UI_FLAGS,
  sampleBuild = false,
  switches?: ServerSwitches,
): boolean {
  const state = flags[flag]
  if (state === 'all') return true
  if (state === 'internal') return isInternalTenant(tenantId, internalHashes) && (FINANCE_NO_SERVER_SWITCH.includes(flag) || switches?.[flag] === true)
  // A drawn part with no backend or page behind it: only the mocked capture build, for its sample school.
  if (state === 'sample') return sampleBuild && isInternalTenant(tenantId, internalHashes)
  return false
}
