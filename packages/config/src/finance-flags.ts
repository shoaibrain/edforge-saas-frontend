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
 *
 * Each flag is 'off', 'internal' (tenants in VITE_INTERNAL_TENANT_IDS), 'sample' (mocked capture build only) or 'all'.
 * Non-production builds may override with VITE_FINANCE_UI_FLAG_OVERRIDES, a JSON map of flag → state.
 */

export type FinanceFlagState = 'off' | 'internal' | 'sample' | 'all'

export const FINANCE_UI_FLAGS = {
  finS5Contracts: 'internal',
  finS6Contracts: 'internal',
  finCheques: 'internal',
  finMoneyApprovals: 'sample',
  finDeliveryReason: 'sample',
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

export function isFinanceFlagOn(
  flag: FinanceFlag,
  tenantId: string | undefined,
  internalIds: readonly string[],
  flags: Readonly<Record<FinanceFlag, FinanceFlagState>> = FINANCE_UI_FLAGS,
  sampleBuild = false,
): boolean {
  const state = flags[flag]
  if (state === 'all') return true
  if (state === 'internal') return !!tenantId && internalIds.includes(tenantId)
  // A drawn part with no backend or page behind it: only the mocked capture build, for its sample school.
  if (state === 'sample') return sampleBuild && !!tenantId && internalIds.includes(tenantId)
  return false
}
