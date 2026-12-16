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
 *
 * Each flag is 'off', 'internal' (the signed-in tenant is tagged internal by the
 * server: `isInternalTenant` on GET /tenants/my/settings, derived from the
 * tenant's immutable tenantTag, so no tenant id ships in the bundle) or 'all'.
 * Non-production builds may override with VITE_FINANCE_UI_FLAG_OVERRIDES, a JSON map of flag → state.
 */

export type FinanceFlagState = 'off' | 'internal' | 'all'

export const FINANCE_UI_FLAGS = {
  finS5Contracts: 'internal',
  finS6Contracts: 'internal',
} as const satisfies Record<string, FinanceFlagState>

export type FinanceFlag = keyof typeof FINANCE_UI_FLAGS

const STATES: readonly FinanceFlagState[] = ['off', 'internal', 'all']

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
  isInternalTenant: boolean | null | undefined,
  flags: Readonly<Record<FinanceFlag, FinanceFlagState>> = FINANCE_UI_FLAGS,
): boolean {
  const state = flags[flag]
  if (state === 'all') return true
  if (state === 'internal') return isInternalTenant === true
  return false
}
