/**
 * Everything one manual payment can be applied to — open invoices and
 * previous (opening) balances — as one table with an amount input per row.
 * Family payments group the rows by child.
 *
 * Presentational and fully controlled: the page owns `allocations` and
 * validation; edits are reported through `onChange`, keyed by invoiceId or
 * `previousBalanceKey(studentId)`.
 */

import { useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, Info, List, Minus } from 'lucide-react'
import { Avatar, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatDate } from '../../../utils/format-date'
import { bsSubOf } from '../invoice-detail/invoice-detail-utils'
import {
  daysPastDue,
  previousBalanceKey,
  rowStanding,
  type OwedSummary,
  type RowStanding,
} from '../../../routes/billing/payments/payment-allocation'

export interface AllocationInvoice {
  invoiceId: string
  invoiceNumber: string
  studentId: string
  studentName: string
  amountDue: number
  dueDate?: string | null
  gradeLevel?: string
  /** What the invoice is for, e.g. its first line item. */
  description?: string
}

export interface AllocationPreviousBalance {
  studentId: string
  studentName: string
  remaining: number
}

interface OwedTableProps {
  invoices: readonly AllocationInvoice[]
  previousBalances: readonly AllocationPreviousBalance[]
  allocations: Record<string, string>
  onChange: (key: string, value: string) => void
  summary: OwedSummary
  format: (amount: number) => string
  settings: ResolvedSettings
  /** Family payments: a header row per child. */
  grouped: boolean
  /** Shown when there is nothing to pay. */
  emptyMessage: string
  now?: Date
}

function parseAmount(raw: string | undefined): number {
  const parsed = parseFloat(raw ?? '')
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

const HEAD =
  'px-3 py-2.5 text-left text-2xs font-medium uppercase tracking-wider text-[rgb(var(--text-tertiary))] bg-[rgb(var(--background-secondary))] border-b border-[rgb(var(--border-primary))] whitespace-nowrap'

const CELL = 'border-b border-[rgb(var(--border-primary))] px-3 py-3 align-middle'

const MONEY = 'whitespace-nowrap font-mono text-xs tabular-nums'

const INPUT =
  'w-28 rounded-lg border bg-[rgb(var(--background-secondary))] px-2.5 py-1.5 text-right font-mono text-sm tabular-nums text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2'

interface Group {
  studentId: string
  studentName: string
  gradeLevel?: string
  invoices: AllocationInvoice[]
  previous?: AllocationPreviousBalance
}

export function OwedTable({
  invoices,
  previousBalances,
  allocations,
  onChange,
  summary,
  format,
  settings,
  grouped,
  emptyMessage,
  now,
}: OwedTableProps) {
  const { t } = useTranslation('payments')

  // Students with invoices first, in invoice order; then students who owe
  // only a previous balance.
  const groups = useMemo(() => {
    const byStudent = new Map<string, Group>()
    for (const inv of invoices) {
      const existing = byStudent.get(inv.studentId)
      if (existing) existing.invoices.push(inv)
      else {
        byStudent.set(inv.studentId, {
          studentId: inv.studentId,
          studentName: inv.studentName,
          gradeLevel: inv.gradeLevel,
          invoices: [inv],
        })
      }
    }
    for (const previous of previousBalances) {
      if (previous.remaining <= 0) continue
      const existing = byStudent.get(previous.studentId)
      if (existing) existing.previous = previous
      else {
        byStudent.set(previous.studentId, {
          studentId: previous.studentId,
          studentName: previous.studentName,
          invoices: [],
          previous,
        })
      }
    }
    return Array.from(byStudent.values())
  }, [invoices, previousBalances])

  const tick = (key: string, owed: number, standing: RowStanding, label: string) => (
    <button
      type="button"
      role="checkbox"
      aria-checked={standing === 'cleared' ? true : standing === 'part' ? 'mixed' : false}
      aria-label={t(
        standing === 'cleared' ? 'recordPayment.table.stopPaying' : 'recordPayment.table.payInFull',
        { item: label },
      )}
      onClick={() => onChange(key, standing === 'cleared' ? '' : String(owed))}
      className="grid h-8 w-8 place-items-center rounded-md transition-colors hover:bg-[rgb(var(--background-tertiary))]"
    >
      <span
        className={cn(
          'grid h-5 w-5 place-items-center rounded-md',
          standing === 'cleared' || standing === 'part'
            ? 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]'
            : 'border-[1.5px] border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))]',
        )}
      >
        {standing === 'cleared' && <Check className="h-3 w-3" strokeWidth={3.2} />}
        {standing === 'part' && <Minus className="h-3 w-3" strokeWidth={3.2} />}
      </span>
    </button>
  )

  const leftAfter = (owed: number, paying: number, standing: RowStanding) => {
    if (standing === 'cleared') {
      return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[rgb(var(--state-success-bg))] px-2 py-0.5 text-xs font-medium text-[rgb(var(--state-success-fg))]">
          <Check className="h-3 w-3" strokeWidth={3} />
          {t('recordPayment.table.cleared')}
        </span>
      )
    }
    if (standing === 'over') return <span className="text-[rgb(var(--text-disabled))]">—</span>
    return (
      <span
        className={cn(
          MONEY,
          standing === 'part'
            ? 'font-semibold text-[rgb(var(--state-warning-fg))]'
            : 'text-[rgb(var(--text-tertiary))]',
        )}
      >
        {format(Math.max(0, owed - paying))}
      </span>
    )
  }

  const amountCell = (
    key: string,
    owed: number,
    exceeds: boolean,
    srLabel: string,
    exceedsMessage: string,
  ) => (
    <td className={cn(CELL, 'text-right')}>
      <label className="sr-only" htmlFor={`alloc-${key}`}>
        {srLabel}
      </label>
      <input
        id={`alloc-${key}`}
        type="number"
        inputMode="decimal"
        min="0"
        max={owed}
        step="0.01"
        value={allocations[key] ?? ''}
        onChange={(e) => onChange(key, e.target.value)}
        placeholder="0.00"
        aria-invalid={exceeds}
        className={cn(
          INPUT,
          // `!`: the shell's global native-input rule otherwise wins the border colour.
          exceeds
            ? '!border-[rgb(var(--state-danger-border))] focus:ring-[rgb(var(--state-danger-border)/0.35)]'
            : 'border-[rgb(var(--border-primary))] focus:border-[rgb(var(--border-focus))] focus:ring-[rgb(var(--border-focus)/0.25)]',
        )}
      />
      {exceeds && (
        <p className="mt-1 text-2xs text-[rgb(var(--state-danger-fg))]">{exceedsMessage}</p>
      )}
    </td>
  )

  const owedCell = (owed: number) => (
    <td className={cn(CELL, 'text-right text-[rgb(var(--text-secondary))]')}>
      <span className={MONEY}>{format(owed)}</span>
    </td>
  )

  return (
    <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <List className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
        <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">
          {t(grouped ? 'recordPayment.table.familyTitle' : 'recordPayment.table.title')}
        </h2>
        <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{summary.rowCount}</span>
        {summary.rowCount > 1 && (
          <span className="ml-auto rounded-full bg-[rgb(var(--background-tertiary))] px-2 py-0.5 text-xs text-[rgb(var(--text-tertiary))]">
            {t('recordPayment.table.oldestFirst')}
          </span>
        )}
      </div>

      {groups.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-[rgb(var(--text-tertiary))]">{emptyMessage}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-max border-collapse">
              <thead>
                <tr>
                  <th className={cn(HEAD, 'w-12')}>
                    <span className="sr-only">{t('recordPayment.table.payInFullColumn')}</span>
                  </th>
                  <th className={HEAD}>{t('recordPayment.table.item')}</th>
                  <th className={HEAD}>{t('recordPayment.table.dueDate')}</th>
                  <th className={cn(HEAD, 'text-right')}>{t('recordPayment.table.owed')}</th>
                  <th className={cn(HEAD, 'text-right')}>
                    {t('recordPayment.table.paying', { currency: settings.currency })}
                  </th>
                  <th className={cn(HEAD, 'text-right')}>{t('recordPayment.table.leftAfter')}</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => {
                  const groupOwed =
                    group.invoices.reduce((sum, inv) => sum + inv.amountDue, 0)
                    + (group.previous?.remaining ?? 0)
                  return [
                    grouped && (
                      <tr key={`${group.studentId}-head`} className="bg-[rgb(var(--background-tertiary))]">
                        <td colSpan={6} className="border-b border-[rgb(var(--border-primary))] px-4 py-2.5">
                          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <Avatar name={group.studentName} size="xs" />
                            <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">
                              {group.studentName}
                            </span>
                            {group.gradeLevel && (
                              <span className="text-xs text-[rgb(var(--text-tertiary))]">
                                {t('recordPayment.payer.grade', { grade: group.gradeLevel })}
                              </span>
                            )}
                            <span className="ml-auto text-xs text-[rgb(var(--text-tertiary))]">
                              {t('recordPayment.table.studentOwes', { amount: format(groupOwed) })}
                            </span>
                          </span>
                        </td>
                      </tr>
                    ),
                    ...group.invoices.map((inv) => {
                      const paying = parseAmount(allocations[inv.invoiceId])
                      const standing = rowStanding(inv.amountDue, paying)
                      const late = daysPastDue(inv.dueDate, now)
                      const dueBs = bsSubOf(inv.dueDate, settings)
                      return (
                        <tr
                          key={inv.invoiceId}
                          className={cn(standing === 'cleared' && 'bg-[rgb(var(--state-success-bg)/0.35)]')}
                        >
                          <td className={cn(CELL, 'w-12')}>
                            {tick(inv.invoiceId, inv.amountDue, standing, inv.invoiceNumber)}
                          </td>
                          <td className={CELL}>
                            <Link
                              to="/invoices/$invoiceId"
                              params={{ invoiceId: inv.invoiceId }}
                              className="whitespace-nowrap font-mono text-sm font-semibold text-[rgb(var(--text-primary))] hover:underline"
                            >
                              {inv.invoiceNumber}
                            </Link>
                            {inv.description && (
                              <span className="mt-0.5 block truncate text-xs text-[rgb(var(--text-tertiary))]">
                                {inv.description}
                              </span>
                            )}
                          </td>
                          <td className={cn(CELL, 'text-sm')}>
                            <span className="block whitespace-nowrap text-[rgb(var(--text-primary))]">
                              {inv.dueDate ? formatDate(inv.dueDate, settings) : '—'}
                            </span>
                            {(dueBs || late > 0) && (
                              <span className="mt-1 flex flex-wrap items-center gap-1.5">
                                {dueBs && (
                                  <span className="font-mono text-2xs text-[rgb(var(--text-tertiary))]">BS {dueBs}</span>
                                )}
                                {late > 0 && (
                                  <span className="whitespace-nowrap rounded-full bg-[rgb(var(--state-danger-bg)/0.6)] px-1.5 py-px text-2xs font-medium text-[rgb(var(--state-danger-fg))]">
                                    {t('recordPayment.table.daysLate', { days: late })}
                                  </span>
                                )}
                              </span>
                            )}
                          </td>
                          {owedCell(inv.amountDue)}
                          {amountCell(
                            inv.invoiceId,
                            inv.amountDue,
                            standing === 'over',
                            t('recordPayment.family.allocationLabel', { invoice: inv.invoiceNumber }),
                            t('recordPayment.family.allocation.exceedsBalance', { balance: format(inv.amountDue) }),
                          )}
                          <td className={cn(CELL, 'text-right text-sm')}>
                            {leftAfter(inv.amountDue, paying, standing)}
                          </td>
                        </tr>
                      )
                    }),
                    group.previous && (() => {
                      const previous = group.previous
                      const key = previousBalanceKey(group.studentId)
                      const paying = parseAmount(allocations[key])
                      const standing = rowStanding(previous.remaining, paying)
                      const label = t('recordPayment.allocation.previousBalance')
                      return (
                        <tr
                          key={key}
                          className={
                            standing === 'cleared'
                              ? 'bg-[rgb(var(--state-success-bg)/0.35)]'
                              : 'bg-[rgb(var(--background-tertiary)/0.6)]'
                          }
                        >
                          <td className={cn(CELL, 'w-12')}>{tick(key, previous.remaining, standing, label)}</td>
                          <td className={CELL}>
                            <span className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{label}</span>
                            <span className="mt-0.5 block text-xs text-[rgb(var(--text-tertiary))]">
                              {t('recordPayment.table.previousBalanceSub')}
                            </span>
                          </td>
                          <td className={cn(CELL, 'text-sm text-[rgb(var(--text-disabled))]')}>—</td>
                          {owedCell(previous.remaining)}
                          {amountCell(
                            key,
                            previous.remaining,
                            standing === 'over',
                            t('recordPayment.allocation.previousBalanceLabel', { student: group.studentName }),
                            t('recordPayment.allocation.exceedsPreviousBalance', { balance: format(previous.remaining) }),
                          )}
                          <td className={cn(CELL, 'text-right text-sm')}>
                            {leftAfter(previous.remaining, paying, standing)}
                          </td>
                        </tr>
                      )
                    })(),
                  ]
                })}
              </tbody>
              <tfoot className="bg-[rgb(var(--background-secondary))]">
                <tr>
                  <td className="px-3 py-3" />
                  <td colSpan={2} className="px-3 py-3 text-sm font-semibold text-[rgb(var(--text-primary))]">
                    {t(grouped ? 'recordPayment.table.familyTotal' : 'recordPayment.table.total')}
                  </td>
                  <td className={cn(MONEY, 'px-3 py-3 text-right font-semibold text-[rgb(var(--text-primary))]')}>
                    {format(summary.totalOwed)}
                  </td>
                  <td className={cn(MONEY, 'px-3 py-3 pr-5 text-right text-sm font-bold text-[rgb(var(--state-success-fg))]')}>
                    {format(summary.paying)}
                  </td>
                  <td className={cn(MONEY, 'px-3 py-3 text-right font-semibold text-[rgb(var(--text-primary))]')}>
                    {format(summary.leftAfter)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="flex items-start gap-2 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-xs text-[rgb(var(--text-tertiary))]">
            <Info className="mt-px h-3.5 w-3.5 flex-none" />
            {t(grouped ? 'recordPayment.table.familyHint' : 'recordPayment.table.hint')}
          </p>
        </>
      )}
    </section>
  )
}
