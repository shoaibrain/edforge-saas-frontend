/**
 * The Finance overview's figures (S10-02, P-3 board 2), from the year's
 * dashboard summary only:
 *
 * - the band's columns: Late (the owed model's late invoices, aged), drafts
 *   not sent, and accounts with an invoice due this week. The board's "Paid
 *   twice?" and "Never paid" have no count on any summary, so they are left
 *   out, never drawn as 0;
 * - the year's money by method, as shares, for the Collected panel;
 * - today's money by method (`cashToday`), for the Today panel.
 */
import type { DashboardSummary } from '@edforge/types'
import type { OwedSummary } from '@edforge/finance-services'
import { paymentMethod, type PaymentMethod } from '../../lib/finance'
import { roundMoney } from '../../utils/amount'

/** On a phone the page is the grouped background, so the band and the panels take the cell surface. */
export const PHONE_SURFACE = 'max-md:bg-[rgb(var(--background-secondary))]'

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

export interface LateColumn {
  /** Late invoices and what they owe (the owed model). */
  invoices: number
  amount: number
  /** Late invoices more than 60 days past due. */
  over60: number
  /** Distinct accounts more than 30 days late, when the server counts them (`overdueAccounts`). */
  accountsOver30: number | null
}

export interface BandColumns {
  /** Null when the owed model gives no figure (malformed, partial or cut-short summary). */
  late: LateColumn | null
  /** Drafts not issued yet; null when the summary does not say. */
  drafts: { count: number; amount: number } | null
  /** Accounts with an invoice due in the school's next seven days; null on a server that does not send it. */
  dueWeek: { accounts: number; amount: number } | null
}

export function bandColumns(s: Pick<DashboardSummary, 'draftTotals' | 'agingDueNext7Days' | 'overdueAccounts'>, owed: OwedSummary): BandColumns {
  const over30 = s.overdueAccounts?.over30
  const drafts = s.draftTotals
  const due = s.agingDueNext7Days
  return {
    late: owed.ok
      ? { invoices: owed.late.invoices, amount: owed.late.amount, over60: owed.lateAges['60+'].invoices, accountsOver30: finite(over30) ? over30 : null }
      : null,
    drafts: drafts && finite(drafts.count) && finite(drafts.amount) ? { count: drafts.count, amount: drafts.amount } : null,
    dueWeek: due && finite(due.accountCount) && finite(due.amount) ? { accounts: due.accountCount, amount: due.amount } : null,
  }
}

/** Shares of money by method (whole percents), largest first; null when the server sends no split. */
export function methodShares(byGateway: Record<string, number> | undefined): Array<{ method: PaymentMethod; amount: number; pct: number }> | null {
  if (!byGateway || typeof byGateway !== 'object') return null
  const out = new Map<PaymentMethod, number>()
  for (const [gateway, amount] of Object.entries(byGateway)) if (finite(amount) && amount > 0) out.set(paymentMethod(gateway), (out.get(paymentMethod(gateway)) ?? 0) + amount)
  const total = [...out.values()].reduce((n, a) => n + a, 0)
  if (total <= 0) return null
  return [...out.entries()].map(([method, amount]) => ({ method, amount: roundMoney(amount), pct: Math.round((amount / total) * 100) })).sort((a, b) => b.amount - a.amount)
}

/** Today's money by method from `cashToday`, when it is today's; null otherwise. */
export function methodsToday(cash: DashboardSummary['cashToday'] | undefined, today: string): Record<PaymentMethod, number> | null {
  if (!cash || cash.date !== today || !cash.byMethod) return null
  const out: Record<PaymentMethod, number> = { cash: 0, bank_transfer: 0, cheque: 0, online: 0 }
  for (const [gateway, amount] of Object.entries(cash.byMethod)) if (Number.isFinite(amount)) out[paymentMethod(gateway)] += amount
  for (const m of Object.keys(out) as PaymentMethod[]) out[m] = roundMoney(out[m])
  return out
}
