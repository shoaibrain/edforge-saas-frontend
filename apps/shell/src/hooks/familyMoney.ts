/**
 * Money on a family page: the school's own currency, else the one on the
 * family's bills. With neither, the figure stands with no symbol: the app's
 * seed currency is a guess, and a guess is never shown.
 */
import { formatCurrency } from '@aibrains/shared-types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { hasFraction } from '@edforge/types/use-currency'

export function familyMoney(settings: Pick<ResolvedSettings, 'currency' | 'currencyConfigured'>, onBills?: string) {
  const currency = settings.currencyConfigured ? settings.currency : onBills
  return (amount: number, { symbol = true }: { symbol?: boolean } = {}) =>
    formatCurrency(amount, (currency ?? '') as Parameters<typeof formatCurrency>[1], { showSymbol: symbol && !!currency, decimals: hasFraction(amount) ? 2 : 0 })
}
