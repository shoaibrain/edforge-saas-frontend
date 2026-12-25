/**
 * YearProgressTrack — Installment node visualization
 *
 * Horizontal progress track: one node per invoice, chronologically ordered.
 * Paid = checkmark (sage). Upcoming = number (muted). Overdue = exclamation (terracotta).
 * Pure CSS, no chart library.
 */

import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { schoolDayOf, schoolToday } from '@edforge/date-utils'
import { ContentSection } from '@edforge/ui'
import { Check, AlertTriangle, Minus } from 'lucide-react'
import { billedChargeOf, isBilled, type Invoice } from '@edforge/types'

export interface YearProgressTrackProps {
  invoices?: Invoice[]
  loading?: boolean
  formatCurrency: (amount: number) => string
  staggerIndex?: number
}

type NodeStatus = 'paid' | 'upcoming' | 'overdue' | 'closed'

interface ProgressNode {
  id: string
  label: string
  amount: number
  status: NodeStatus
  dueDate?: string
}

const NODE_STYLES: Record<NodeStatus, { node: string; text: string }> = {
  paid: {
    node: 'bg-[rgb(var(--state-success-bg))] border-[rgb(var(--state-success-fg))]',
    text: 'text-[rgb(var(--state-success-fg))]',
  },
  upcoming: {
    node: 'bg-[rgb(var(--background-secondary))] border-[rgb(var(--border-tertiary))]',
    text: 'text-[rgb(var(--text-tertiary))]',
  },
  closed: {
    node: 'bg-[rgb(var(--background-secondary))] border-[rgb(var(--border-tertiary))]',
    text: 'text-[rgb(var(--text-tertiary))]',
  },
  overdue: {
    node: 'bg-[rgb(var(--state-danger-bg))] border-[rgb(var(--state-danger-fg))]',
    text: 'text-[rgb(var(--state-danger-fg))]',
  },
}

export function YearProgressTrack({
  invoices,
  loading,
  formatCurrency,
  staggerIndex = 2,
}: YearProgressTrackProps) {
  const { t } = useTranslation('portal')

  const { nodes, totalAmount } = useMemo(() => {
    if (!invoices || invoices.length === 0) return { nodes: [], totalAmount: 0 }

    const todayIso = schoolToday()
    const sorted = invoices.filter(isBilled).sort((a, b) =>
      (a.dueDate ?? '').localeCompare(b.dueDate ?? '')
    )

    const total = sorted.reduce((s, i) => s + billedChargeOf(i), 0)

    const result: ProgressNode[] = sorted.map((inv, i) => {
      let status: NodeStatus = 'upcoming'
      const dueDay = schoolDayOf(inv.dueDate)
      if (inv.status === 'written_off') {
        status = 'closed'
      } else if (inv.status === 'paid') {
        status = 'paid'
      } else if (inv.status === 'overdue' || (dueDay != null && dueDay < todayIso)) {
        status = 'overdue'
      }

      return {
        id: inv.id,
        label: inv.billingPeriod ?? `#${i + 1}`,
        amount: billedChargeOf(inv),
        status,
        dueDate: inv.dueDate,
      }
    })

    return { nodes: result, totalAmount: total }
  }, [invoices])

  if (loading || nodes.length === 0) return null

  return (
    <ContentSection
      eyebrow={t('fees.yearOnOneLine')}
      staggerIndex={staggerIndex}
    >
      <p className="text-sm font-medium mb-4 text-[rgb(var(--text-secondary))]">
        {formatCurrency(totalAmount)} total
      </p>

      {/* Progress track */}
      <div className="flex items-center gap-0 overflow-x-auto pb-2">
        {nodes.map((node, i) => {
          const styles = NODE_STYLES[node.status]
          return (
            <div key={node.id} className="flex items-center shrink-0">
              {/* Connecting line (before node, except first) */}
              {i > 0 && (
                <div
                  className={`w-8 sm:w-12 h-0.5 ${
                    node.status === 'paid' || nodes[i - 1].status === 'paid'
                      ? 'bg-[rgb(var(--state-success-fg))]'
                      : 'bg-[rgb(var(--border-primary)/0.35)]'
                  }`}
                />
              )}

              {/* Node */}
              <div className="flex flex-col items-center gap-1">
                <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center ${styles.node}`}>
                  {node.status === 'paid' ? (
                    <Check className={`w-3.5 h-3.5 ${styles.text}`} />
                  ) : node.status === 'closed' ? (
                    <Minus className={`w-3.5 h-3.5 ${styles.text}`} />
                  ) : node.status === 'overdue' ? (
                    <AlertTriangle className={`w-3 h-3 ${styles.text}`} />
                  ) : (
                    <span className={`text-xs font-bold tabular-nums ${styles.text}`}>
                      {i + 1}
                    </span>
                  )}
                </div>
                <span className={`text-xs font-mono tabular-nums text-center max-w-20 line-clamp-2 break-words ${styles.text}`}>
                  {node.label}
                </span>
                <span className="text-xs font-mono tabular-nums text-center text-[rgb(var(--text-tertiary))] max-[19em]:w-min">
                  {formatCurrency(node.amount)}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </ContentSection>
  )
}
