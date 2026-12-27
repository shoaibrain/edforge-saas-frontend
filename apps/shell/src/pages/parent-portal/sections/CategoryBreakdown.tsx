/**
 * CategoryBreakdown — Fee type breakdown card
 *
 * Shows fee types with amounts and percentage bars.
 * Derives from invoice line items (grouped by fee type).
 * ABAC verified: fee-structures endpoint accessible to Parent role (§1.8a).
 */

import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { ContentSection, AnimatedProgressBar } from '@edforge/ui'
import { billedChargeOf, isBilled, type Invoice, type InvoiceLineItem } from '@edforge/types'

export interface CategoryBreakdownProps {
  invoices?: Invoice[]
  loading?: boolean
  formatCurrency: (amount: number) => string
  staggerIndex?: number
}

/**
 * A bill's charge shared over its lines by their totals, in cents, so the
 * categories add up to what the page says the family is charged. A credit or an
 * adjustment belongs to the bill and not to one line.
 */
function sharesOf(charge: number, lines: InvoiceLineItem[]): number[] {
  const weights = lines.map((l) => l.total ?? (l.amount ?? 0) * (l.quantity ?? 1))
  const whole = weights.reduce((sum, w) => sum + w, 0)
  if (!whole) return lines.map(() => 0)
  const cents = Math.round(charge * 100)
  let running = 0
  let given = 0
  return weights.map((w) => {
    running += w
    const upTo = Math.round((cents * running) / whole)
    const share = upTo - given
    given = upTo
    return share
  })
}

interface FeeCategory {
  name: string
  amount: number
  percentage: number
}

export function CategoryBreakdown({
  invoices,
  loading,
  formatCurrency,
  staggerIndex = 5,
}: CategoryBreakdownProps) {
  const { t } = useTranslation('portal')

  const categories = useMemo((): FeeCategory[] => {
    if (!invoices || invoices.length === 0) return []

    // Aggregate line items by description (fee type name)
    const map = new Map<string, number>()
    for (const inv of invoices.filter(isBilled)) {
      if (!inv.lineItems) continue
      const shares = sharesOf(billedChargeOf(inv), inv.lineItems)
      inv.lineItems.forEach((item, i) => {
        const name = item.description || 'Other'
        map.set(name, (map.get(name) ?? 0) + shares[i])
      })
    }

    const total = Array.from(map.values()).reduce((s, v) => s + v, 0)
    if (total === 0) return []

    return Array.from(map.entries())
      .map(([name, cents]) => ({
        name,
        amount: cents / 100,
        percentage: Math.round((cents / total) * 100),
      }))
      .sort((a, b) => b.amount - a.amount)
  }, [invoices])

  if (loading || categories.length === 0) return null

  return (
    <ContentSection heading={t('fees.categoryBreakdown')} staggerIndex={staggerIndex}>
      <div className="rounded-xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] p-4 max-[19em]:px-2 mt-3 space-y-3">
        {categories.map((cat) => (
          <div key={cat.name}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 mb-1">
              <span
                className="text-xs font-medium text-[rgb(var(--text-secondary))]"
              >
                {cat.name}
              </span>
              <span
                className="ml-auto text-right text-xs font-mono tabular-nums whitespace-nowrap shrink-0 max-[19em]:whitespace-normal max-[19em]:shrink text-[rgb(var(--text-primary))]"
              >
                {formatCurrency(cat.amount)}
              </span>
            </div>
            <AnimatedProgressBar
              percentage={cat.percentage}
              color="rgb(var(--state-success-fg))"
              label={cat.name}
            />
          </div>
        ))}
      </div>
    </ContentSection>
  )
}
