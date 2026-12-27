/**
 * Late bills, the one figure for them (RB-2). Read without a year, because a
 * bill left unpaid last year is still late. `lateBills` holds the definition.
 */
import { useMemo } from 'react'
import { figureOf, lateBills, OFF, type LateBills } from '@edforge/api-client/hooks'
import { useDashboardSummary } from './usePayments'

export function useLateBills(schoolId: string | null | undefined, { canRead = true }: { canRead?: boolean } = {}): LateBills {
  const { data, error } = useDashboardSummary(schoolId ?? '', undefined, { enabled: canRead })
  return useMemo(() => {
    if (!canRead) return { count: OFF, amount: OFF }
    const of = (pick: keyof LateBills) => figureOf({ data, error }, (summary) => lateBills(summary)[pick])
    return { count: of('count'), amount: of('amount') }
  }, [data, error, canRead])
}
