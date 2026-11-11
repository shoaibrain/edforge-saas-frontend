/**
 * PaymentAllocationList
 *
 * Presentational, fully controlled list of everything one manual payment can
 * be applied to: open invoices and students' previous (opening) balances,
 * grouped by student, each row with an editable amount input. Renders a
 * running allocated total against the total owed. The page owns `allocations`
 * state and validation; this component only renders and reports edits via
 * `onChange`, keyed by invoiceId or `previousBalanceKey(studentId)`.
 */

import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { UuidBadge } from '@edforge/archetype'
import { previousBalanceKey } from '../../../routes/billing/payments/payment-allocation'

export interface AllocationInvoice {
  invoiceId: string
  invoiceNumber: string
  studentId: string
  studentName: string
  amountDue: number
}

export interface AllocationPreviousBalance {
  studentId: string
  studentName: string
  remaining: number
}

interface PaymentAllocationListProps {
  openInvoices: readonly AllocationInvoice[]
  previousBalances: readonly AllocationPreviousBalance[]
  /** Server-suggested per-invoice amounts, shown as a hint (family mode). */
  suggestedAllocation?: ReadonlyArray<{ invoiceId: string; amount: number }>
  /** Controlled allocation map: target key → raw amount input string. */
  allocations: Record<string, string>
  onChange: (key: string, value: string) => void
  format: (amount: number) => string
  /** Shown when there is nothing to pay. */
  emptyMessage: string
}

function parseAmount(raw: string | undefined): number {
  const parsed = parseFloat(raw ?? '')
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

const INPUT_BASE =
  'w-full px-2.5 py-1.5 text-sm text-right border rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2'
const INPUT_OK =
  'border-[rgb(var(--border-primary))] focus:ring-[rgb(var(--border-focus)/0.35)]'
const INPUT_INVALID =
  'border-[rgb(var(--state-danger-border))] focus:ring-[rgb(var(--state-danger-border)/0.35)]'

export function PaymentAllocationList({
  openInvoices,
  previousBalances,
  suggestedAllocation = [],
  allocations,
  onChange,
  format,
  emptyMessage,
}: PaymentAllocationListProps) {
  const { t } = useTranslation('payments')

  const owedPreviousBalances = useMemo(
    () => previousBalances.filter((p) => p.remaining > 0),
    [previousBalances],
  )

  // Students with invoices first, in invoice order; then students who owe
  // only a previous balance.
  const groups = useMemo(() => {
    const byStudent = new Map<
      string,
      { studentName: string; invoices: AllocationInvoice[]; previousBalance?: AllocationPreviousBalance }
    >()
    for (const inv of openInvoices) {
      const existing = byStudent.get(inv.studentId)
      if (existing) existing.invoices.push(inv)
      else byStudent.set(inv.studentId, { studentName: inv.studentName, invoices: [inv] })
    }
    for (const previous of owedPreviousBalances) {
      const existing = byStudent.get(previous.studentId)
      if (existing) existing.previousBalance = previous
      else {
        byStudent.set(previous.studentId, {
          studentName: previous.studentName,
          invoices: [],
          previousBalance: previous,
        })
      }
    }
    return Array.from(byStudent.entries()).map(([studentId, g]) => ({ studentId, ...g }))
  }, [openInvoices, owedPreviousBalances])

  const totalOwed = useMemo(
    () =>
      openInvoices.reduce((sum, inv) => sum + inv.amountDue, 0)
      + owedPreviousBalances.reduce((sum, p) => sum + p.remaining, 0),
    [openInvoices, owedPreviousBalances],
  )

  const allocatedTotal = useMemo(
    () =>
      openInvoices.reduce((sum, inv) => sum + parseAmount(allocations[inv.invoiceId]), 0)
      + owedPreviousBalances.reduce(
        (sum, p) => sum + parseAmount(allocations[previousBalanceKey(p.studentId)]),
        0,
      ),
    [openInvoices, owedPreviousBalances, allocations],
  )

  const suggestedById = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of suggestedAllocation) m.set(s.invoiceId, s.amount)
    return m
  }, [suggestedAllocation])

  if (groups.length === 0) {
    return (
      <div className="py-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
        {emptyMessage}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const previous = group.previousBalance
        const previousKey = previousBalanceKey(group.studentId)
        const previousExceeds =
          !!previous && parseAmount(allocations[previousKey]) > previous.remaining
        return (
          <div key={group.studentId} className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">
                {group.studentName}
              </span>
              <span className="text-xs text-[rgb(var(--text-tertiary))]">
                <UuidBadge value={group.studentId} />
              </span>
            </div>
            {group.invoices.map((inv) => {
              const suggested = suggestedById.get(inv.invoiceId)
              const exceeds = parseAmount(allocations[inv.invoiceId]) > inv.amountDue
              return (
                <div
                  key={inv.invoiceId}
                  className="flex items-start gap-3 px-3 py-2.5 rounded-lg border border-[rgb(var(--border-primary))]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[rgb(var(--text-primary))] truncate">
                      {inv.invoiceNumber}
                    </div>
                    <div className="text-xs text-[rgb(var(--text-secondary))]">
                      {t('recordPayment.family.amountDue', {
                        amount: format(inv.amountDue),
                      })}
                      {suggested != null && suggested > 0 && (
                        <span className="ml-2 text-[rgb(var(--text-tertiary))]">
                          {t('recordPayment.family.suggested', {
                            amount: format(suggested),
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="w-32 flex-shrink-0">
                    <label className="sr-only" htmlFor={`alloc-${inv.invoiceId}`}>
                      {t('recordPayment.family.allocationLabel', {
                        invoice: inv.invoiceNumber,
                      })}
                    </label>
                    <input
                      id={`alloc-${inv.invoiceId}`}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max={inv.amountDue}
                      step="0.01"
                      value={allocations[inv.invoiceId] ?? ''}
                      onChange={(e) => onChange(inv.invoiceId, e.target.value)}
                      placeholder="0.00"
                      aria-invalid={exceeds}
                      className={`${INPUT_BASE} ${exceeds ? INPUT_INVALID : INPUT_OK}`}
                    />
                    {exceeds && (
                      <p className="mt-1 text-2xs text-right text-[rgb(var(--state-danger-fg))]">
                        {t('recordPayment.family.allocation.exceedsBalance', {
                          balance: format(inv.amountDue),
                        })}
                      </p>
                    )}
                  </div>
                </div>
              )
            })}
            {previous && (
              <div className="flex items-start gap-3 px-3 py-2.5 rounded-lg border border-dashed border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))]">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-[rgb(var(--text-primary))] truncate">
                    {t('recordPayment.allocation.previousBalance')}
                  </div>
                  <div className="text-xs text-[rgb(var(--text-secondary))]">
                    {t('recordPayment.allocation.previousBalanceRemaining', {
                      amount: format(previous.remaining),
                    })}
                  </div>
                </div>
                <div className="w-32 flex-shrink-0">
                  <label className="sr-only" htmlFor={`alloc-${previousKey}`}>
                    {t('recordPayment.allocation.previousBalanceLabel', {
                      student: group.studentName,
                    })}
                  </label>
                  <input
                    id={`alloc-${previousKey}`}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max={previous.remaining}
                    step="0.01"
                    value={allocations[previousKey] ?? ''}
                    onChange={(e) => onChange(previousKey, e.target.value)}
                    placeholder="0.00"
                    aria-invalid={previousExceeds}
                    className={`${INPUT_BASE} ${previousExceeds ? INPUT_INVALID : INPUT_OK}`}
                  />
                  {previousExceeds && (
                    <p className="mt-1 text-2xs text-right text-[rgb(var(--state-danger-fg))]">
                      {t('recordPayment.allocation.exceedsPreviousBalance', {
                        balance: format(previous.remaining),
                      })}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )
      })}

      <div className="bg-[rgb(var(--background-secondary))] rounded-lg p-4 space-y-1.5">
        <div className="flex justify-between text-sm text-[rgb(var(--text-secondary))]">
          <span>{t('recordPayment.allocation.totalOwed')}</span>
          <span className="font-medium text-[rgb(var(--text-primary))]">
            {format(totalOwed)}
          </span>
        </div>
        <div className="flex justify-between text-sm font-semibold text-[rgb(var(--text-primary))] border-t border-[rgb(var(--border-primary))] pt-2">
          <span>{t('recordPayment.family.allocatedTotal')}</span>
          <span>{format(allocatedTotal)}</span>
        </div>
      </div>
    </div>
  )
}
