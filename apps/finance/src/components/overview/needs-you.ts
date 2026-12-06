/**
 * "Needs you": what the school should act on, counted only from the year's
 * dashboard summary, the same lines on the desktop and the phone (S4-06).
 * Cheques waiting to clear stay out until the server knows (edforge#1505).
 */
import type { DashboardSummary } from '@edforge/types'
import { owedByAge } from '../../lib/finance'

export type PhoneNeedId = 'late30' | 'drafts' | 'dueWeek'

export interface PhoneNeed {
  id: PhoneNeedId
  /** Accounts when `accounts` is set, else invoices. */
  count: number
  /** The count is distinct student accounts (`overdueAccounts.over30`, `agingDueNext7Days.accountCount`), not invoices. */
  accounts?: true
}

/**
 * Needs you on the overview (#756 §6.4, board F1), on the desktop and on
 * the phone upright and on its side, one line each, in the board's order:
 * what is late more than the one threshold (`NEEDS_YOU_LATE_DAYS`, S3-09)
 * first (the module's lead item, §4.5), then the drafts not issued yet. Only
 * what the year's dashboard summary counts, so neither reads a whole-school
 * list. The lead row counts accounts once the server sends
 * `overdueAccounts.over30` (edforge#1610: distinct accounts with an invoice
 * more than 30 days past due today, whatever the year); an older server only
 * ages invoices, so the row then counts invoices. Last, the accounts with an
 * invoice falling due in the school's next seven days (`agingDueNext7Days`,
 * edforge#1611), when the server sends it. A row with nothing to count is
 * left out.
 */
export function phoneNeedsYou(summary: Pick<DashboardSummary, 'agingReport' | 'draftTotals' | 'overdueAccounts' | 'agingDueNext7Days'>): PhoneNeed[] {
  const over30 = summary.overdueAccounts?.over30
  const rows: PhoneNeed[] = [
    over30 !== undefined ? { id: 'late30', count: over30, accounts: true } : { id: 'late30', count: owedByAge(summary).over30.invoices },
    { id: 'drafts', count: summary.draftTotals?.count ?? 0 },
    { id: 'dueWeek', count: summary.agingDueNext7Days?.accountCount ?? 0, accounts: true },
  ]
  return rows.filter((row) => row.count > 0)
}
